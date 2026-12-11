const API_URL = "http://127.0.0.1:5000/api";

// ===============================
// 1. LOAD TICKETS
// ===============================

async function loadTickets() {
    try {
        const response = await fetch(`${API_URL}/tickets`);
        const tickets = await response.json();

        if (!response.ok) {
            throw new Error(tickets.error || "Unable to load tickets");
        }

        displayTickets(tickets);
        updateDashboard(tickets);

    } catch (error) {
        console.error("Backend Error:", error.message);
    }
}


// ===============================
// 2. DISPLAY TICKETS
// ===============================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function displayTickets(tickets) {

    const table = document.getElementById("ticketTable");

    if (!tickets.length) {
        table.innerHTML = `
            <tr>
                <td colspan="5">No tickets available</td>
            </tr>`;
        return;
    }

    table.innerHTML = tickets.map(ticket => `
        <tr>
            <td>${escapeHTML(ticket.id)}</td>
            <td>${escapeHTML(ticket.title)}</td>
            <td>${escapeHTML(ticket.category)}</td>
            <td>${escapeHTML(ticket.priority)}</td>

            <td>
                <strong>${escapeHTML(ticket.status)}</strong>

                <br><br>

                <small>
                    Assigned: ${escapeHTML(ticket.assigned_to || "Not Assigned")}
                </small>

                <br><br>

                <button class="assign-btn" data-id="${escapeHTML(ticket.id)}">
                    Assign
                </button>

                <br><br>

                <select class="status-select" data-id="${escapeHTML(ticket.id)}">
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                </select>

                <button class="update-btn" data-id="${escapeHTML(ticket.id)}">
                    Update Status
                </button>
            </td>
        </tr>
    `).join("");

    tickets.forEach(ticket => {
        const select = document.querySelector(
            `.status-select[data-id="${ticket.id}"]`
        );

        if (select) {
            select.value = ticket.status;
        }
    });
}


// ===============================
// 3. DASHBOARD STATISTICS
// ===============================

function updateDashboard(tickets) {

    document.getElementById("totalTickets").textContent =
        tickets.length;

    document.getElementById("openTickets").textContent =
        tickets.filter(t => t.status === "Open").length;

    document.getElementById("progressTickets").textContent =
        tickets.filter(t => t.status === "In Progress").length;

    document.getElementById("resolvedTickets").textContent =
        tickets.filter(t => t.status === "Resolved").length;
}


// ===============================
// 4. CREATE NEW TICKET
// ===============================

document.getElementById("ticketForm").addEventListener(
    "submit",
    async function(event) {

        event.preventDefault();

        const ticket = {
            title: document.getElementById("title").value.trim(),
            category: document.getElementById("category").value,
            priority: document.getElementById("priority").value,
            description: document.getElementById("description").value.trim()
        };

        try {

            const response = await fetch(`${API_URL}/tickets`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(ticket)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || "Ticket creation failed");
            }

            alert("Ticket created successfully!");

            this.reset();

            await loadTickets();

        } catch (error) {
            alert("Unable to create ticket: " + error.message);
        }
    }
);


// ===============================
// 5. ASSIGN TICKET
// ===============================

document.getElementById("ticketTable").addEventListener(
    "click",
    async function(event) {

        if (!event.target.classList.contains("assign-btn")) {
            return;
        }

        const ticketId = event.target.dataset.id;

        const assignedTo = prompt("Enter support person name:");

        if (!assignedTo || !assignedTo.trim()) {
            return;
        }

        try {

            const response = await fetch(
                `${API_URL}/tickets/${ticketId}/assign`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        assigned_to: assignedTo.trim()
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || "Assignment failed");
            }

            alert("Ticket assigned successfully!");

            await loadTickets();

        } catch (error) {
            alert("Assignment failed: " + error.message);
        }
    }
);


// ===============================
// 6. UPDATE TICKET STATUS
// ===============================

document.getElementById("ticketTable").addEventListener(
    "click",
    async function(event) {

        if (!event.target.classList.contains("update-btn")) {
            return;
        }

        const ticketId = event.target.dataset.id;

        const select = document.querySelector(
            `.status-select[data-id="${ticketId}"]`
        );

        const newStatus = select.value;

        try {

            const response = await fetch(
                `${API_URL}/tickets/${ticketId}/status`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        status: newStatus
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || "Status update failed");
            }

            alert("Ticket status updated successfully!");

            await loadTickets();

        } catch (error) {
            alert("Status update failed: " + error.message);
        }
    }
);


// ===============================
// 7. AI ASSISTANT CHAT
// ===============================

const chatForm = document.getElementById("chatForm");

chatForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    const input = document.getElementById("chatInput");
    const messages = document.getElementById("chatMessages");
    const status = document.getElementById("chatStatus");
    const sendButton = document.getElementById("sendButton");

    const message = input.value.trim();

    if (!message) return;

    const userMessage = document.createElement("div");
    userMessage.className = "user-message";
    userMessage.textContent = message;

    messages.appendChild(userMessage);

    input.value = "";
    sendButton.disabled = true;
    status.textContent = "AI is thinking...";

    const botMessage = document.createElement("div");
    botMessage.className = "bot-message";
    botMessage.textContent = "Please wait...";

    messages.appendChild(botMessage);

    messages.scrollTop = messages.scrollHeight;

    try {

        const response = await fetch(`${API_URL}/ai/chat`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: message
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "AI response failed");
        }

        botMessage.textContent = result.reply || "No response received.";

        status.textContent = "";

    } catch (error) {

        botMessage.textContent =
            "Sorry! " + error.message;

        status.textContent = "AI Assistant encountered an error.";

    } finally {

        sendButton.disabled = false;
        input.focus();
        messages.scrollTop = messages.scrollHeight;

    }

});


// ===============================
// 8. SIDEBAR NAVIGATION
// ===============================

const menuItems = document.querySelectorAll(".sidebar ul li");

menuItems.forEach(item => {

    item.addEventListener("click", function() {

        const pageId = this.dataset.page;

        document.querySelectorAll(".page").forEach(page => {
            page.classList.remove("active");
        });

        document.getElementById(pageId).classList.add("active");

        menuItems.forEach(menu => {
            menu.classList.remove("active");
        });

        this.classList.add("active");

        if (pageId === "myTicketsPage") {
            loadTickets();
        }

        if (this.dataset.scroll === "ticketForm") {

            document.getElementById("ticketFormSection")
                .scrollIntoView({
                    behavior: "smooth"
                });
        }

    });

});


// ===============================
// 9. INITIALIZE APPLICATION
// ===============================

document.addEventListener("DOMContentLoaded", function() {
    loadTickets();
});