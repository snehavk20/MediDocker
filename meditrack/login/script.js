async function login() {
  const email    = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const loginBtn = document.getElementById('loginBtn');
 
  if (!email || !password) {
    showError('Please enter your email and password.');
    return;
  }
 
  loginBtn.disabled = true;
  loginBtn.textContent = 'Logging in…';
 
  try {
    const res = await fetch('http://localhost:5000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
 
    const data = await res.json();
 
    if (data.status === 'success') {
      localStorage.setItem('loggedIn', 'true');
      localStorage.setItem('token', data.token);
      window.location.href = 'http://localhost:5173';  // → React dashboard
    } else {
      showError(data.message || 'Invalid email or password.');
    }
  } catch (err) {
    showError('Cannot reach server. Make sure backend is running on port 5000.');
    console.error(err);
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = 'Login';
  }
}
 
// ── SIGNUP ───────────────────────────────────────────────────
async function signup() {
  const username  = document.getElementById('fullName').value.trim();
  const email     = document.getElementById('signupEmail').value.trim();
  const password  = document.getElementById('password').value;
  const signupBtn = document.getElementById('signupBtn');
 
  if (!username || !email || !password) {
    showError('Please fill in all fields.');
    return;
  }
 
  signupBtn.disabled = true;
  signupBtn.textContent = 'Creating account…';
 
  try {
    const res = await fetch('http://localhost:5000/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password }),
    });
 
    const data = await res.json();
 
    if (data.status === 'success') {
      showSuccess('Account created! Redirecting to login…');
      setTimeout(() => { window.location.href = 'login.html'; }, 1500);
    } else {
      showError(data.message || 'Signup failed. Please try again.');
    }
  } catch (err) {
    showError('Cannot reach server. Make sure backend is running on port 5000.');
    console.error(err);
  } finally {
    signupBtn.disabled = false;
    signupBtn.textContent = 'Create Account';
  }
}
 
// ── TOGGLE PASSWORD VISIBILITY ───────────────────────────────
function togglePassword(inputId, btnEl) {
  const input = document.getElementById(inputId);
  const isHidden = input.type === 'password';
  input.type = isHidden ? 'text' : 'password';
  btnEl.textContent = isHidden ? 'Hide' : 'Show';
}
 
// ── HELPERS ──────────────────────────────────────────────────
function showError(msg) {
  const el = document.getElementById('statusMsg');
  if (!el) return;
  el.textContent = msg;
  el.className = 'text-sm rounded-lg px-4 py-2 text-red-600 bg-red-50 border border-red-200';
  el.classList.remove('hidden');
}
 
function showSuccess(msg) {
  const el = document.getElementById('statusMsg');
  if (!el) return;
  el.textContent = msg;
  el.className = 'text-sm rounded-lg px-4 py-2 text-green-600 bg-green-50 border border-green-200';
  el.classList.remove('hidden');
}
 
// ── ENTER KEY SUPPORT ────────────────────────────────────────
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Enter') return;
  if (document.getElementById('loginEmail'))  login();
  if (document.getElementById('fullName'))    signup();
});
 