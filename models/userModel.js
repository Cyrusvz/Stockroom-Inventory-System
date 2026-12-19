const User = require("./User");

module.exports = {
  findByUsername: (username) => User.findOne({ username }),

  create: (username, hash, role) =>
    User.create({ username, password_hash: hash, role }),

  updatePassword: (username, hash) =>
    User.findOneAndUpdate({ username }, { password_hash: hash }, { new: true })
};
