// ─── src/data/api.js ─────────────────────────────────────────────────────────

const BASE = "http://localhost:5000/api";

// ─── HELPERS ─────────────────────────────────────────────────────────────────

const getToken = () => localStorage.getItem("token");

const headers = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${getToken()}`,
});

const handle = async (res) => {

  if (res.status === 401) {

    localStorage.removeItem("token");
    localStorage.removeItem("loggedIn");

    window.location.replace("/login/index.html");

    return;
  }

  if (!res.ok) {

    const err = await res.json().catch(() => ({}));

    throw new Error(err.error || `HTTP ${res.status}`);
  }

  return res.json();
};

const get = (url) =>
  fetch(url, {
    headers: headers(),
  }).then(handle);

const post = (url, body) =>
  fetch(url, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
  }).then(handle);

const put = (url, body) =>
  fetch(url, {
    method: "PUT",
    headers: headers(),
    body: JSON.stringify(body),
  }).then(handle);

const del = (url) =>
  fetch(url, {
    method: "DELETE",
    headers: headers(),
  }).then(handle);



// ─── EXPENSES ────────────────────────────────────────────────────────────────

export const getExpenses = () =>
  get(`${BASE}/expenses`);

export const addExpense = (data) =>
  post(`${BASE}/expenses`, data);

export const updateExpense = (id, data) =>
  put(`${BASE}/expenses/${id}`, data);

export const deleteExpense = (id) =>
  del(`${BASE}/expenses/${id}`);



// ─── DOCTOR VISITS ───────────────────────────────────────────────────────────

export const getDoctorVisits = () =>
  get(`${BASE}/doctors`);

export const addDoctorVisit = (data) =>
  post(`${BASE}/doctors`, data);

export const updateDoctorVisit = (id, data) =>
  put(`${BASE}/doctors/${id}`, data);

export const deleteDoctorVisit = (id) =>
  del(`${BASE}/doctors/${id}`);



// ─── PRESCRIPTIONS ───────────────────────────────────────────────────────────

export const getPrescriptions = () =>
  get(`${BASE}/prescription`);

export const addPrescription = (data) =>
  post(`${BASE}/prescription`, data);

export const deletePrescription = (id) =>
  del(`${BASE}/prescription/${id}`);



// ─── CALENDAR ────────────────────────────────────────────────────────────────

export const getCalendarEvents = (month, year) =>
  get(`${BASE}/calendar?month=${month}&year=${year}`);

export const addCalendarEvent = (data) =>
  post(`${BASE}/calendar`, data);

export const deleteCalendarEvent = (id) =>
  del(`${BASE}/calendar/${id}`);



// ─── REPORTS ─────────────────────────────────────────────────────────────────

export const getReports = () =>
  get(`${BASE}/reports`);

export const addReport = (data) =>
  post(`${BASE}/reports`, data);

export const deleteReport = (id) =>
  del(`${BASE}/reports/${id}`);

// Dashboard summary of stored reports + analysed CBC values
export const getReportOverview = () =>
  get(`${BASE}/report/overview`);

// Trend / pattern analysis across CBC reports (uses the analysis service)
export const getReportHistory = () =>
  get(`${BASE}/report/history`);



// ─── USER PROFILE ────────────────────────────────────────────────────────────

export const getProfile = () =>
  get(`${BASE}/profile`);

export const saveProfile = (profile) =>
  post(`${BASE}/profile`, profile);



// ─── CHATBOT ────────────────────────────────────────────────────────────────

// history: earlier messages [{ role, text, kind }] so the assistant remembers the chat
export const askChatbot = async (message, history = []) => {

  const response = await fetch(`${BASE}/chatbot/ask`, {

    method: "POST",

    headers: headers(),

    body: JSON.stringify({ message, history }),
  });

  return handle(response);
};


// ─── WALLPAPER ────────────────────────────────────────────────────────────────
export const downloadEmergencyWallpaper = async () => {

  const response = await fetch(
    `${BASE}/emergency-wallpaper`,
    {
      headers: headers()
    }
  );

  if (!response.ok) {
    throw new Error("Failed to generate wallpaper");
  }

  return response.blob();
};