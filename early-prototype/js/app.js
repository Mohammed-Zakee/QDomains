const API_URL = window.API_URL || 'http://localhost:5000';

function getToken() { return localStorage.getItem('token'); }
function authHeaders() {
    const token = getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(url, options = {}) {
    const res = await fetch(url, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...authHeaders(),
            ...options.headers
        }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `${res.status} ${res.statusText}`);
    return data;
}

function displayMessage(selector, message, type = 'success') {
    const container = document.querySelector(selector);
    if (!container) return;
    container.textContent = message;
    container.className = `message ${type}`;
    setTimeout(() => { container.textContent = ''; container.className = 'message'; }, 5000);
}

async function initLogin() {
    const loginForm = document.getElementById('loginForm');
    const registerLink = document.getElementById('registerLink');
    const registerSection = document.getElementById('registerSection');
    const registerForm = document.getElementById('registerForm');

    if (!loginForm) return;

    registerLink?.addEventListener('click', (e) => {
        e.preventDefault();
        registerSection.style.display = registerSection.style.display === 'none' ? 'block' : 'none';
    });

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;
        try {
            const data = await request(`${API_URL}/api/auth/login`, { method: 'POST', body: JSON.stringify({ email, password }) });
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            displayMessage('#message', 'Login successful! Redirecting...', 'success');
            setTimeout(() => window.location.href = 'dashboard.html', 800);
        } catch (err) {
            displayMessage('#message', err.message, 'error');
        }
    });

    registerForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('regName').value.trim();
        const email = document.getElementById('regEmail').value.trim();
        const password = document.getElementById('regPassword').value;
        try {
            const data = await request(`${API_URL}/api/auth/register`, { method: 'POST', body: JSON.stringify({ name, email, password }) });
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            displayMessage('#message', 'Registration successful! Redirecting to dashboard...', 'success');
            setTimeout(() => window.location.href = 'dashboard.html', 800);
        } catch (err) {
            displayMessage('#message', err.message, 'error');
        }
    });
}

async function initDashboard() {
    if (!window.location.pathname.includes('dashboard.html')) return;

    const token = getToken();
    if (!token) return window.location.href = 'login.html';

    const loggedInUser = JSON.parse(localStorage.getItem('user') || '{}');
    document.getElementById('dashboardGreeting').textContent = `Hello, ${loggedInUser.name || 'User'}!`;

    try {
        const [domains, tickets, packages] = await Promise.all([
            request(`${API_URL}/api/domains`),
            request(`${API_URL}/api/tickets`),
            request(`${API_URL}/api/packages`)
        ]);

        document.getElementById('domainCount').textContent = `${domains.length} domains`;
        document.getElementById('ticketCount').textContent = `${tickets.length} tickets`;
        document.getElementById('packageCount').textContent = `${packages.length} packages`;

        const domainBody = document.querySelector('#domainTable tbody');
        domainBody.innerHTML = domains.map(d =>
            `<tr><td>${d.domain}</td><td>${d.package || 'N/A'}</td><td>${d.status}</td><td>${new Date(d.expiresAt).toLocaleDateString()}</td><td><button data-id="${d.id}" class="delete-domain btn-small">Delete</button></td></tr>`
        ).join('');

        domainBody.querySelectorAll('.delete-domain').forEach(btn => {
            btn.addEventListener('click', async () => {
                try {
                    await request(`${API_URL}/api/domains/${btn.dataset.id}`, { method: 'DELETE' });
                    displayMessage('#domainMessage', 'Domain deleted successfully', 'success');
                    initDashboard();
                } catch (err) {
                    displayMessage('#domainMessage', err.message, 'error');
                }
            });
        });

        const packageSelect = document.getElementById('packageSelect');
        packageSelect.innerHTML = `<option value="">Select package</option>${packages.map(p => `<option value="${p.id}">${p.name} – ${p.currency} ${p.price}/${p.period}</option>`).join('')}`;

        const packagesList = document.getElementById('packagesList');
        packagesList.innerHTML = packages.map(p =>
            `<div class="package-card ${p.popular ? 'popular' : ''}">
                <h4>${p.name}</h4>
                <p class="price">${p.currency} ${p.price}/${p.period}</p>
                <ul>${(p.features || []).map(feature => `<li>${feature}</li>`).join('')}</ul>
                <button class="btn-primary buy-package" data-id="${p.id}">Choose Plan</button>
            </div>`
        ).join('');

        packagesList.querySelectorAll('.buy-package').forEach(btn => {
            btn.addEventListener('click', () => {
                packageSelect.value = btn.dataset.id;
                document.getElementById('newDomain').focus();
            });
        });

        const ticketBody = document.querySelector('#ticketTable tbody');
        ticketBody.innerHTML = tickets.map(t =>
            `<tr><td>${t.subject}</td><td>${t.status}</td><td>${t.priority}</td><td>${new Date(t.createdAt).toLocaleString()}</td></tr>`
        ).join('');

    } catch (err) {
        console.error(err);
        if (err.message.includes('401') || err.message.includes('Invalid token')) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = 'login.html';
        }
    }

    const domainForm = document.getElementById('registerDomainForm');
    domainForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const domain = document.getElementById('newDomain').value.trim();
        const pkg = document.getElementById('packageSelect').value;
        if (!domain) return displayMessage('#domainMessage', 'Enter a domain name', 'error');
        try {
            const added = await request(`${API_URL}/api/domains`, { method: 'POST', body: JSON.stringify({ domain, package: pkg }) });
            displayMessage('#domainMessage', `Domain ${added.domain} registered successfully`, 'success');
            domainForm.reset();
            setTimeout(initDashboard, 500);
        } catch (err) {
            displayMessage('#domainMessage', err.message, 'error');
        }
    });

    document.getElementById('createTicketForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const subject = document.getElementById('ticketSubject').value.trim();
        const message = document.getElementById('ticketMessage').value.trim();
        const priority = document.getElementById('ticketPriority').value;
        if (!subject || !message) return displayMessage('#ticketMessage', 'Subject and message are required', 'error');

        try {
            await request(`${API_URL}/api/tickets`, { method: 'POST', body: JSON.stringify({ subject, message, priority }) });
            displayMessage('#ticketMessage', 'Support ticket created successfully', 'success');
            e.target.reset();
            setTimeout(initDashboard, 500);
        } catch (err) {
            displayMessage('#ticketMessage', err.message, 'error');
        }
    });
}

function initLogout() {
    const logoutBtn = document.getElementById('logout');
    logoutBtn?.addEventListener('click', function() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = 'index.html';
    });
}

document.addEventListener('DOMContentLoaded', () => {
    initLogin();
    initDashboard();
    initLogout();

    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            tabButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            tabContents.forEach(content => content.classList.remove('active'));
            const tabId = button.getAttribute('data-tab');
            document.getElementById(tabId)?.classList.add('active');
        });
    });
});