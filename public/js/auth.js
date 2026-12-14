// Login + Register page logic.
function showError(message) {
  const box = document.getElementById('error');
  box.textContent = message;
  box.classList.remove('d-none');
}

const loginForm = document.getElementById('loginForm');
if (loginForm) {
  document.querySelectorAll('#demoAccounts button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('email').value = btn.dataset.email;
      document.getElementById('password').value = 'demo1234';
    });
  });
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    if (!email || !password) return showError('Please enter your email and password.');
    try {
      const data = await API.post('/auth/login', { email, password });
      API.saveSession(data.token, data.profile);
      location.href = '/dashboard'; // dashboard routes by role
    } catch (err) { showError(err.message); }
  });
}

const registerForm = document.getElementById('registerForm');
if (registerForm) {
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
      full_name: document.getElementById('full_name').value.trim(),
      email: document.getElementById('email').value.trim(),
      phone: document.getElementById('phone').value.trim(),
      password: document.getElementById('password').value,
    };
    const confirm = document.getElementById('confirm').value;
    if (!body.full_name || !body.email || !body.phone) return showError('Please fill in all fields.');
    if (body.password.length < 6) return showError('Password must be at least 6 characters.');
    if (body.password !== confirm) return showError('Passwords do not match.');
    try {
      const data = await API.post('/auth/register', body);
      if (data.needsConfirmation) {
        const info = document.getElementById('info');
        info.textContent = data.message;
        info.classList.remove('d-none');
        return;
      }
      API.saveSession(data.token, data.profile);
      location.href = '/dashboard';
    } catch (err) { showError(err.message); }
  });
}
