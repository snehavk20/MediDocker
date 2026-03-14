console.log('MediDocker landing page loaded.');
 
// ── Smooth scrolling for nav links ──────────────────────────
document.querySelectorAll('nav ul li a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function (e) {
    e.preventDefault();
    const target = document.querySelector(this.getAttribute('href'));
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});
 
// ── Active nav link highlight on scroll ─────────────────────
window.addEventListener('scroll', () => {
  const sections = document.querySelectorAll('section[id]');
  const navLinks = document.querySelectorAll('nav ul li a');
  let current = '';
 
  sections.forEach(section => {
    if (window.pageYOffset >= section.offsetTop - 200) {
      current = section.getAttribute('id');
    }
  });
 
  navLinks.forEach(link => {
    link.classList.remove('active');
    if (link.getAttribute('href') === `#${current}`) {
      link.classList.add('active');
    }
  });
});
 
// ── Buttons on landing page → go to login/signup ─────────────
function goLogin() {
  window.location.href = 'http://localhost:5173/login/login.html';
}
 
function goSignup() {
  window.location.href = 'http://localhost:5173/login/signup.html';
}