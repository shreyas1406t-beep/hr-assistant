// Dashboard Interactions logic
document.addEventListener('DOMContentLoaded', () => {
    // Shared functionality
    const currentUser = JSON.parse(localStorage.getItem('currentUser') || '{}');
    const userRoleElement = document.getElementById('userRole');
    const userEmailElement = document.getElementById('userEmail');
    const userInitialElement = document.getElementById('userInitial');

    if (userEmailElement) userEmailElement.textContent = currentUser.email || 'User';
    if (userRoleElement) userRoleElement.textContent = (currentUser.role || 'HR').toUpperCase();
    if (userInitialElement && currentUser.email) {
        userInitialElement.textContent = currentUser.email[0].toUpperCase();
    }

    // HR Dashboard Specifics
    const jobForm = document.getElementById('jobForm');
    if (jobForm) {
        jobForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const btn = jobForm.querySelector('button');
            const originalText = btn.textContent;
            
            btn.innerHTML = '<span class="loading-spinner"></span> Creating...';
            btn.disabled = true;

            setTimeout(() => {
                alert('Job created successfully!');
                btn.textContent = originalText;
                btn.disabled = false;
                jobForm.reset();
            }, 1000);
        });
    }

    // Feedback Sending
    const feedbackForm = document.getElementById('feedbackForm');
    if (feedbackForm) {
        feedbackForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const btn = feedbackForm.querySelector('button');
            btn.disabled = true;
            btn.textContent = 'Sending...';

            setTimeout(() => {
                alert('Feedback sent successfully!');
                btn.disabled = false;
                btn.textContent = 'Send Feedback';
                feedbackForm.reset();
            }, 800);
        });
    }

    // Resume Upload simulation
    const resumeInput = document.getElementById('resumeUpload');
    if (resumeInput) {
        resumeInput.addEventListener('change', (e) => {
            const fileName = e.target.files[0] ? e.target.files[0].name : 'No file chosen';
            const statusBox = document.getElementById('uploadStatus');
            if (statusBox) {
                statusBox.style.display = 'block';
                statusBox.textContent = `Selected: ${fileName}`;
            }
        });

        const uploadBtn = document.getElementById('uploadBtn');
        if (uploadBtn) {
            uploadBtn.addEventListener('click', () => {
                if (!resumeInput.files[0]) {
                    alert('Please select a file first.');
                    return;
                }
                uploadBtn.disabled = true;
                uploadBtn.textContent = 'Uploading...';
                
                setTimeout(() => {
                    alert('Resume uploaded successfully!');
                    uploadBtn.disabled = false;
                    uploadBtn.textContent = 'Upload Resume';
                    document.getElementById('uploadStatus').textContent = 'Successfully Uploaded: ' + resumeInput.files[0].name;
                }, 1500);
            });
        }
    }

    // === NEW HR VERIFICATION LOGIC ===
    const pendingListContainer = document.getElementById('pendingVerificationsList');
    if (pendingListContainer) {
        window.fetchPendingDocuments = async function() {
            const token = localStorage.getItem('jwt_token');
            if(!token) return;

            try {
                const res = await fetch('http://localhost:5000/documents', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if(res.ok) {
                    const docs = await res.json();
                    renderPendingDocuments(docs);
                } else if(res.status === 401 || res.status === 403) {
                    pendingListContainer.innerHTML = '<p class="status-rejected">Unauthorized to view verifications.</p>';
                }
            } catch(e) {
                console.error(e);
                pendingListContainer.innerHTML = '<p class="status-rejected">Error fetching verifications.</p>';
            }
        };

        function renderPendingDocuments(docs) {
            if (docs.length === 0) {
                pendingListContainer.innerHTML = '<div style="padding: 16px; text-align: center; color: var(--text-secondary);">No pending verifications.</div>';
                return;
            }

            let html = '';
            docs.forEach(doc => {
                html += `
                    <div class="candidate-item" id="doc-${doc.id}">
                        <div class="candidate-info">
                            <div class="profile-img" style="width: 32px; height: 32px; font-size: 0.75rem; background: rgba(251, 188, 5, 0.2);">
                                <i data-lucide="file-text" style="width: 16px; color: #FBBC05;"></i>
                            </div>
                            <div>
                                <div style="font-weight: 500; font-size: 0.875rem;">${doc.email}</div>
                                <div style="font-size: 0.75rem; color: var(--text-secondary);">Uploaded: ${new Date(doc.uploaded_at).toLocaleDateString()}</div>
                            </div>
                        </div>
                        <div style="display: flex; gap: 8px;">
                            <a href="http://localhost:5000/uploads/${doc.file_url}" target="_blank" class="btn btn-secondary" style="padding: 6px 12px; font-size: 0.75rem;">
                                <i data-lucide="eye" style="width: 14px; margin-right: 4px;"></i> View
                            </a>
                            <button onclick="approveDocument(${doc.id})" class="btn btn-primary" style="padding: 6px 12px; font-size: 0.75rem; background: #81C995; color: #000; border: none;">
                                <i data-lucide="check" style="width: 14px;"></i>
                            </button>
                            <button onclick="rejectDocument(${doc.id})" class="btn btn-primary" style="padding: 6px 12px; font-size: 0.75rem; background: #F28B82; color: #000; border: none;">
                                <i data-lucide="x" style="width: 14px;"></i>
                            </button>
                        </div>
                    </div>
                `;
            });
            pendingListContainer.innerHTML = html;
            lucide.createIcons();
        }

        window.approveDocument = async function(id) {
            if(!confirm("Approve this offer letter and verify the user?")) return;
            try {
                const res = await fetch(`http://localhost:5000/approve/${id}`, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('jwt_token')}` }
                });
                if(res.ok) {
                    alert('Document Approved!');
                    fetchPendingDocuments();
                } else alert('Failed to approve');
            } catch(e) { console.error(e); }
        };

        window.rejectDocument = async function(id) {
            if(!confirm("Reject this offer letter?")) return;
            try {
                const res = await fetch(`http://localhost:5000/reject/${id}`, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('jwt_token')}` }
                });
                if(res.ok) {
                    alert('Document Rejected!');
                    fetchPendingDocuments();
                } else alert('Failed to reject');
            } catch(e) { console.error(e); }
        };

        // Initial fetch
        fetchPendingDocuments();
    }

    // === CHATBOT INTEGRATION ===
    const chatInput = document.getElementById('chatInput');
    const sendChatBtn = document.getElementById('sendChatBtn');
    const chatMessages = document.getElementById('chatMessages');
    const micBtn = document.getElementById('micBtn');
    const toggleSpeakerBtn = document.getElementById('toggleSpeakerBtn');
    const speakerIcon = document.getElementById('speakerIcon');

    if (chatInput && sendChatBtn && chatMessages) {
        let isSpeakerOn = false;

        toggleSpeakerBtn.addEventListener('click', () => {
            isSpeakerOn = !isSpeakerOn;
            if (isSpeakerOn) {
                speakerIcon.setAttribute('data-lucide', 'volume-2');
                toggleSpeakerBtn.classList.replace('btn-secondary', 'btn-primary');
            } else {
                speakerIcon.setAttribute('data-lucide', 'volume-x');
                toggleSpeakerBtn.classList.replace('btn-primary', 'btn-secondary');
                window.speechSynthesis.cancel();
            }
            lucide.createIcons();
        });

        const speakText = (text) => {
            if (!isSpeakerOn) return;
            const utterance = new SpeechSynthesisUtterance(text);
            window.speechSynthesis.speak(utterance);
        };

        const renderMessage = (text, sender) => {
            const msgDiv = document.createElement('div');
            if (sender === 'user') {
                msgDiv.className = 'feedback-msg feedback-hr';
                msgDiv.style.margin = '0';
                msgDiv.style.alignSelf = 'flex-end';
                msgDiv.style.maxWidth = '80%';
                msgDiv.style.background = 'rgba(129, 201, 149, 0.2)';
                msgDiv.innerHTML = `
                    <div style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 4px; text-align: right;">You</div>
                    ${text}
                `;
            } else {
                msgDiv.className = 'feedback-msg feedback-ai';
                msgDiv.style.margin = '0';
                msgDiv.style.alignSelf = 'flex-start';
                msgDiv.style.maxWidth = '80%';
                msgDiv.innerHTML = `
                    <div style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 4px;">HR Bot</div>
                    ${text}
                `;
                speakText(text);
            }
            chatMessages.appendChild(msgDiv);
            chatMessages.scrollTop = chatMessages.scrollHeight;
        };

        const sendMessage = async () => {
            const text = chatInput.value.trim();
            if (!text) return;

            renderMessage(text, 'user');
            chatInput.value = '';
            chatInput.disabled = true;
            sendChatBtn.disabled = true;

            try {
                const token = localStorage.getItem('jwt_token');
                const res = await fetch('http://localhost:5000/chat', {
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ message: text })
                });

                if (res.ok) {
                    const data = await res.json();
                    renderMessage(data.response, 'bot');
                } else {
                    renderMessage('Sorry, I encountered an error. Are you logged in?', 'bot');
                }
            } catch (err) {
                console.error(err);
                renderMessage('Error communicating with the server.', 'bot');
            } finally {
                chatInput.disabled = false;
                sendChatBtn.disabled = false;
                chatInput.focus();
            }
        };

        sendChatBtn.addEventListener('click', sendMessage);
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') sendMessage();
        });

        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition && micBtn) {
            const recognition = new SpeechRecognition();
            recognition.continuous = false;
            recognition.interimResults = false;

            recognition.onstart = () => {
                micBtn.classList.replace('btn-secondary', 'btn-primary');
                chatInput.placeholder = "Listening...";
            };

            recognition.onresult = (event) => {
                const transcript = event.results[0][0].transcript;
                chatInput.value = transcript;
                sendMessage();
            };

            recognition.onerror = (event) => {
                console.error("Speech recognition error", event.error);
                micBtn.classList.replace('btn-primary', 'btn-secondary');
                chatInput.placeholder = "Type your message...";
            };

            recognition.onend = () => {
                micBtn.classList.replace('btn-primary', 'btn-secondary');
                chatInput.placeholder = "Type your message...";
            };

            micBtn.addEventListener('click', () => {
                try {
                    recognition.start();
                } catch(e) { console.error(e); }
            });
        }
    }
    // Animate Chart Bars on load (for Performance page)
    const bars = document.querySelectorAll('.chart-bar');
    bars.forEach(bar => {
        const height = bar.getAttribute('data-height');
        setTimeout(() => {
            bar.style.height = height + '%';
        }, 400);
    });

    // Global Logout for all new pages
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            localStorage.removeItem('jwt_token');
            localStorage.removeItem('currentUser');
            window.location.href = 'login.html';
        });
    }
});

// Mobile menu toggle
function toggleSidebar() {
    const sidebar = document.querySelector('.sidebar');
    sidebar.classList.toggle('open');
}
