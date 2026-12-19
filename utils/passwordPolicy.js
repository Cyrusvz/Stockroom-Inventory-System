const COMMON = ['password', 'admin', '12345678', 'qwerty', 'letmein', 'stockroom', 'welcome'];

function checkPassword(password, username = '') {
  if (typeof password !== 'string') return 'Invalid password';
  if (password.length < 12) return 'Password must be at least 12 characters';
  if (password.length > 128) return 'Password is too long (max 128)';
  if (!/[a-z]/.test(password)) return 'Add a lowercase letter';
  if (!/[A-Z]/.test(password)) return 'Add an uppercase letter';
  if (!/[0-9]/.test(password)) return 'Add a number';
  if (!/[^A-Za-z0-9]/.test(password)) return 'Add a symbol (e.g. ! @ # $ -)';
  const lower = password.toLowerCase();
  if (username && lower.includes(username.toLowerCase())) return 'Password cannot contain the username';
  if (COMMON.some(w => lower.includes(w))) return 'Password is too common';
  return null;
}

module.exports = { checkPassword };
