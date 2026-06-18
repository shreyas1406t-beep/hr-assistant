// Real Authentication API Logic
const API_URL = 'http://localhost:5000';

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const signupForm = document.getElementById('signupForm');

    // Handle Login
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('email').value;
            const password = document.getElementById('password').value;

            if (!email || !password) {
                alert('Please fill in all fields');
                return;
            }

            const btn = loginForm.querySelector('button');
            btn.disabled = true;
            btn.textContent = 'Signing In...';

            try {
                const res = await fetch(`${API_URL}/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });
                
                const data = await res.json();
                
                if (res.ok) {
                    localStorage.setItem('jwt_token', data.token);
                    localStorage.setItem('currentUser', JSON.stringify(data.user));
                    handleRedirect(data.user);
                } else {
                    alert(data.message || 'Login failed');
                }
            } catch (err) {
                console.error('Login error:', err);
                alert('A network error occurred. Is backend running?');
            } finally {
                btn.disabled = false;
                btn.textContent = 'Sign In';
            }
        });
    }

    // Handle Signup
    if (signupForm) {
        signupForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('email').value;
            const password = document.getElementById('password').value;
            const role = document.getElementById('role').value;

            if (!email || !password || !role) {
                alert('Please fill in all fields');
                return;
            }

            const btn = signupForm.querySelector('button');
            btn.disabled = true;
            btn.textContent = 'Creating Account...';

            try {
                const res = await fetch(`${API_URL}/auth/signup`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password, role })
                });

                const data = await res.json();
                
                if (res.ok) {
                    localStorage.setItem('jwt_token', data.token);
                    localStorage.setItem('currentUser', JSON.stringify(data.user));
                    alert('Signup successful!');
                    handleRedirect(data.user);
                } else {
                    alert(data.message || 'Signup failed');
                }
            } catch (err) {
                console.error('Signup error:', err);
                alert('A network error occurred.');
            } finally {
                btn.disabled = false;
                btn.textContent = 'Get Started';
            }
        });
    }

    function handleRedirect(user) {
        if (user.role === 'hr') {
            window.location.href = 'hr-dashboard.html';
        } else {
            // Employee role - check verification
            if (!user.is_verified) {
                window.location.href = 'upload-offer.html';
            } else {
                window.location.href = 'dashboard.html';
            }
        }
    }

    // Logout functionality
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            localStorage.removeItem('jwt_token');
            localStorage.removeItem('currentUser');
            window.location.href = 'login.html';
        });
    }

    // Protect dashboard routes on page load
    const path = window.location.pathname;
    if (path.includes('dashboard')) {
        const token = localStorage.getItem('jwt_token');
        const user = JSON.parse(localStorage.getItem('currentUser') || '{}');
        
        if (!token || !user.email) {
            window.location.href = 'login.html';
            return;
        }

        // Check verification for employees
        if (user.role === 'employee' && !user.is_verified) {
            // Fetch latest status from API to be sure
            fetch(`${API_URL}/my-document-status`, {
                headers: { 'Authorization': `Bearer ${token}` }
            })
            .then(res => res.json())
            .then(data => {
                if (!data.is_verified) {
                    window.location.href = 'upload-offer.html';
                } else {
                    // Update user localstorage with verified flag
                    user.is_verified = true;
                    localStorage.setItem('currentUser', JSON.stringify(user));
                }
            })
            .catch(() => {
                window.location.href = 'upload-offer.html';
            });
        }
    }
});
