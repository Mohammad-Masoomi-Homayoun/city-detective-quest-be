/**
 * Minimal JSON-file persistence layer with a Mongoose-compatible API.
 *
 * Each model is stored as an array of records in `<DATA_DIR>/<collection>.json`.
 * Supported surface (what the controllers use):
 *   new Model(data).save()
 *   Model.find(filter) / findOne(filter) / findById(id)
 *   Model.findOneAndUpdate / findByIdAndUpdate(id, update, { new })
 *   Model.findOneAndDelete / findByIdAndDelete(id)
 *   query.sort({ field: 1 | -1 }), query.populate(path | [paths])
 *   doc.populate(path | [paths])
 *
 * Schema features: String/Number/Boolean/ObjectId refs, nested schemas,
 * arrays, required, enum, default, unique, timestamps.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

// Vercel's filesystem is read-only except for /tmp, which is ephemeral.
const DATA_DIR =
  process.env.DATA_DIR ||
  (process.env.VERCEL
    ? path.join(os.tmpdir(), "city-detective-data")
    : path.join(__dirname, "..", "data"));

const ID_PATTERN = /^[0-9a-f]{24}$/i;
const models = {};

const newId = () => crypto.randomBytes(12).toString("hex");

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

const filePath = (collection) => path.join(DATA_DIR, `${collection}.json`);

function readAll(collection) {
  try {
    return JSON.parse(fs.readFileSync(filePath(collection), "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

// Write to a temp file and rename, so a crash never leaves a half-written file.
function writeAll(collection, records) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const target = filePath(collection);
  const tmp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(records, null, 2));
  fs.renameSync(tmp, target);
}

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

class Schema {
  constructor(definition, options = {}) {
    this.fields = {};
    for (const [key, value] of Object.entries(definition)) {
      this.fields[key] = normalize(value);
    }
    this.timestamps = Boolean(options.timestamps);
  }

  // Returns a casted copy of `input` with unknown fields dropped.
  // Validation messages are pushed into `errors`.
  cast(input, errors, prefix = "") {
    const out = {};
    if (input && input._id !== undefined && input._id !== null) {
      out._id = String(input._id);
    }
    for (const [key, spec] of Object.entries(this.fields)) {
      const value = castField(spec, input ? input[key] : undefined, prefix + key, errors);
      if (value !== undefined) out[key] = value;
    }
    return out;
  }
}

Schema.Types = { ObjectId: "ObjectId" };

function normalize(value) {
  if (Array.isArray(value)) return { array: normalize(value[0] ?? {}) };
  if (value instanceof Schema || typeof value === "function" || value === Schema.Types.ObjectId) {
    return { type: value };
  }
  if (value && typeof value === "object" && "type" in value) return { ...value };
  return { type: null }; // untyped / mixed
}

function castField(spec, value, fieldPath, errors) {
  if (value === undefined || value === null) {
    if (spec.default !== undefined) {
      value = typeof spec.default === "function" ? spec.default() : spec.default;
    } else if (spec.array) {
      value = [];
    }
  }

  if (spec.array) {
    const items = Array.isArray(value) ? value : [value];
    return items.map((item, i) => castField(spec.array, item, `${fieldPath}.${i}`, errors));
  }

  if (value === undefined || value === null || value === "") {
    if (spec.required) {
      errors.push(`${fieldPath}: Path \`${fieldPath}\` is required.`);
      return undefined;
    }
    return spec.type === String && value === "" ? "" : undefined;
  }

  const fail = (typeName) => {
    errors.push(
      `${fieldPath}: Cast to ${typeName} failed for value ${JSON.stringify(value)} at path "${fieldPath}"`
    );
    return undefined;
  };

  let cast;
  if (spec.type === String) {
    if (typeof value === "object") return fail("string");
    cast = String(value);
  } else if (spec.type === Number) {
    cast = typeof value === "object" ? NaN : Number(value);
    if (Number.isNaN(cast)) return fail("Number");
  } else if (spec.type === Boolean) {
    if ([true, "true", 1, "1"].includes(value)) cast = true;
    else if ([false, "false", 0, "0"].includes(value)) cast = false;
    else return fail("Boolean");
  } else if (spec.type === Schema.Types.ObjectId) {
    // Accept a raw id or a populated document.
    const id = typeof value === "object" ? value._id : value;
    if (!ID_PATTERN.test(String(id))) return fail("ObjectId");
    cast = String(id);
  } else if (spec.type instanceof Schema) {
    if (typeof value !== "object" || Array.isArray(value)) return fail("Embedded");
    const sub = spec.type.cast(value, errors, `${fieldPath}.`);
    cast = sub._id ? sub : { _id: newId(), ...sub };
  } else {
    cast = value;
  }

  if (spec.enum && !spec.enum.includes(cast)) {
    errors.push(`${fieldPath}: \`${cast}\` is not a valid enum value for path \`${fieldPath}\`.`);
  }
  return cast;
}

// ---------------------------------------------------------------------------
// Query (thenable, chainable like a Mongoose query)
// ---------------------------------------------------------------------------

function matches(record, filter = {}) {
  return Object.entries(filter).every(([key, expected]) =>
    expected === undefined
      ? record[key] === undefined
      : record[key] !== undefined && String(record[key]) === String(expected)
  );
}

function sortRecords(docs, spec) {
  const keys = Object.entries(spec);
  return [...docs].sort((a, b) => {
    for (const [key, dir] of keys) {
      const order = [-1, "-1", "desc", "descending"].includes(dir) ? -1 : 1;
      if (a[key] < b[key]) return -order;
      if (a[key] > b[key]) return order;
    }
    return 0;
  });
}

class Query {
  constructor(run) {
    this.run = run;
    this.sortSpec = null;
    this.populatePaths = [];
  }

  sort(spec) {
    this.sortSpec = spec;
    return this;
  }

  populate(paths) {
    this.populatePaths.push(...[].concat(paths));
    return this;
  }

  async exec() {
    let result = await this.run();
    if (Array.isArray(result) && this.sortSpec) result = sortRecords(result, this.sortSpec);
    if (this.populatePaths.length) {
      for (const doc of [].concat(result || [])) await doc.populate(this.populatePaths);
    }
    return result;
  }

  then(resolve, reject) {
    return this.exec().then(resolve, reject);
  }

  catch(reject) {
    return this.exec().catch(reject);
  }
}

// ---------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------

function validationError(modelName, errors) {
  const err = new Error(`${modelName} validation failed: ${errors.join(", ")}`);
  err.name = "ValidationError";
  return err;
}

function model(name, schema) {
  const lower = name.toLowerCase();
  const collection = lower.endsWith("s") ? lower : `${lower}s`;

  class Model {
    constructor(data = {}) {
      Object.defineProperty(this, "isNew", { value: true, writable: true, enumerable: false });
      const { _id, ...rest } = data;
      this._id = _id ? String(_id) : newId();
      Object.assign(this, rest);
    }

    static hydrate(record) {
      const doc = new Model(record);
      doc.isNew = false;
      return doc;
    }

    async save() {
      const errors = [];
      const casted = schema.cast(this, errors);
      if (errors.length) throw validationError(name, errors);

      const records = readAll(collection);

      for (const [key, spec] of Object.entries(schema.fields)) {
        if (!spec.unique || casted[key] === undefined) continue;
        if (records.some((r) => r._id !== this._id && r[key] === casted[key])) {
          throw new Error(
            `E11000 duplicate key error collection: ${collection} dup key: { ${key}: ${JSON.stringify(casted[key])} }`
          );
        }
      }

      const index = records.findIndex((r) => r._id === this._id);
      const record = { ...casted, _id: this._id };
      if (schema.timestamps) {
        const now = new Date().toISOString();
        record.createdAt = index >= 0 ? records[index].createdAt : now;
        record.updatedAt = now;
      }

      if (index >= 0) records[index] = record;
      else records.push(record);
      writeAll(collection, records);

      for (const key of Object.keys(this)) delete this[key];
      Object.assign(this, { _id: record._id }, record);
      this.isNew = false;
      return this;
    }

    // Replaces ref ids with the referenced documents (null if missing).
    async populate(paths) {
      for (const p of [].concat(paths || [])) {
        const spec = schema.fields[p];
        const RefModel = spec && spec.ref && models[spec.ref];
        const value = this[p];
        if (!RefModel || value === undefined || value === null || typeof value === "object") continue;
        this[p] = (await RefModel.findById(value)) || null;
      }
      return this;
    }

    toObject() {
      return { ...this };
    }

    static find(filter = {}) {
      return new Query(() =>
        readAll(collection)
          .filter((r) => matches(r, filter))
          .map(Model.hydrate)
      );
    }

    static findOne(filter = {}) {
      return new Query(() => {
        const record = readAll(collection).find((r) => matches(r, filter));
        return record ? Model.hydrate(record) : null;
      });
    }

    static findById(id) {
      return Model.findOne({ _id: String(id) });
    }

    static findOneAndUpdate(filter, update = {}, options = {}) {
      return new Query(async () => {
        const record = readAll(collection).find((r) => matches(r, filter));
        if (!record) return null;

        const doc = Model.hydrate(record);
        const { _id, createdAt, updatedAt, ...changes } = update.$set || update;
        for (const [key, value] of Object.entries(changes)) {
          if (value !== undefined) doc[key] = value; // like Mongoose, ignore undefined
        }
        await doc.save();
        return options.new ? doc : Model.hydrate(record);
      });
    }

    static findByIdAndUpdate(id, update, options) {
      return Model.findOneAndUpdate({ _id: String(id) }, update, options);
    }

    static findOneAndDelete(filter) {
      return new Query(() => {
        const records = readAll(collection);
        const index = records.findIndex((r) => matches(r, filter));
        if (index < 0) return null;
        const [removed] = records.splice(index, 1);
        writeAll(collection, records);
        return Model.hydrate(removed);
      });
    }

    static findByIdAndDelete(id) {
      return Model.findOneAndDelete({ _id: String(id) });
    }
  }

  Object.defineProperty(Model, "name", { value: name });
  Model.modelName = name;
  Model.collectionName = collection;
  models[name] = Model;
  return Model;
}

module.exports = { Schema, model, DATA_DIR };
