const { Schema, model } = require("../store/fileModel");

const userSchema = new Schema({
  name: String,
  email: {
    type: String,
    unique: true,
  },
  password: String,
  profilePic: String,
});

const Users = model("Users", userSchema);

module.exports = Users;
