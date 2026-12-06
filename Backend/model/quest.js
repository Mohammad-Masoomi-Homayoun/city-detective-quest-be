const { Schema, model } = require("../store/fileModel");

const questSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    puzzle: {
      type: Schema.Types.ObjectId,
      ref: "Puzzle",
      required: true,
    },
    investigationSite: {
      type: Schema.Types.ObjectId,
      ref: "InvestigationSite",
      required: true,
    },
  },
  { timestamps: true }
);

const Quest = model("Quest", questSchema);

module.exports = Quest;
