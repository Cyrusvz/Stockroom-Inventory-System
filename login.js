const form = document.getElementById('loginForm');
const btn = document.getElementById('loginBtn');
const errorBox = document.getElementById('error');
const pw = document.getElementById('password');
const toggle = document.getElementById('togglePw');

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = false;
}

toggle.addEventListener('click', () => {
  const show = pw.type === 'password';
  pw.type = show ? 'text' : 'password';
  toggle.textContent = show ? 'Hide' : 'Show';
  toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBox.hidden = true;

  const username = document.getElementById('username').value.trim();
  if (!username || !pw.value) {
    return showError('Enter your username and password');
  }

  btn.disabled = true;
  btn.textContent = 'Signing in...';
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password: pw.value })
    });
    if (res.ok) {
      window.location.href = '/';
      return;
    }
    const data = await res.json().catch(() => ({}));
    showError(data.error || 'Login failed');
  } catch (err) {
    showError('Cannot reach the server');
  }
  btn.disabled = false;
  btn.textContent = 'Sign in';
});