require('dotenv').config();

const readline = require('readline');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDB } = require('./utils/db');
const User = require('./models/userModel');
const { checkPassword } = require('./utils/passwordPolicy');

function ask(question, hidden = false) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl._writeToOutput = function (s) {
      if (hidden && !/[\r\n]/.test(s) && s !== question) rl.output.write('*');
      else rl.output.write(s);
    };
    rl.question(question, answer => { rl.close(); console.log(); resolve(answer); });
  });
}

(async () => {
  try {
    await connectDB();

    const username = (await ask('Username: ')).trim();
    if (!/^[A-Za-z0-9_.-]{3,32}$/.test(username)) {
      return console.log('Username must be 3-32 characters (letters, numbers, _ . -)');
    }
    const role = (await ask('Role (admin/staff): ')).trim().toLowerCase();
    if (!['admin', 'staff'].includes(role)) return console.log('Role must be admin or staff');

    const password = await ask('Password: ', true);
    const problem = checkPassword(password, username);
    if (problem) return console.log('Rejected: ' + problem);

    const confirm = await ask('Confirm password: ', true);
    if (confirm !== password) return console.log('Passwords do not match');

    const hash = await bcrypt.hash(password, 12);
    if (await User.findByUsername(username)) {
      await User.updatePassword(username, hash);
      console.log('Password updated for ' + username);
    } else {
      await User.create(username, hash, role);
      console.log(role + ' account created: ' + username);
    }
  } catch (error) {
    console.error('Setup failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
