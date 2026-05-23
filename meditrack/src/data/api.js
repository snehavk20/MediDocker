// ─── src/data/api.js ─────────────────────────────────────────────────────────
// All backend calls. Token is read from localStorage on every request.
// const API = "http://localhost:5000/api/profile";
const BASE = "http://localhost:5000/api";

// ─── HELPERS ─────────────────────────────────────────────────────────────────
const getToken = () => localStorage.getItem("token");

const headers = () => ({
  "Content-Type": "application/json",
  "Authorization": `Bearer ${getToken()}`,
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

const get  = (url)       => fetch(url, { headers: headers() }).then(handle);
const post = (url, body) => fetch(url, { method: "POST",   headers: headers(), body: JSON.stringify(body) }).then(handle);
const del  = (url)       => fetch(url, { method: "DELETE", headers: headers() }).then(handle);

// ─── EXPENSES ────────────────────────────────────────────────────────────────
export const getExpenses   = ()     => get(`${BASE}/expenses`);
export const addExpense    = (data) => post(`${BASE}/expenses`, data);
export const deleteExpense = (id)   => del(`${BASE}/expenses/${id}`);

// ─── PRESCRIPTIONS ───────────────────────────────────────────────────────────
export const getPrescriptions   = ()     => get(`${BASE}/prescriptions`);
export const addPrescription    = (data) => post(`${BASE}/prescriptions`, data);
export const deletePrescription = (id)   => del(`${BASE}/prescriptions/${id}`);

// ─── DOCTOR VISITS ───────────────────────────────────────────────────────────
export const getDoctorVisits   = ()     => get(`${BASE}/doctors`);
export const addDoctorVisit    = (data) => post(`${BASE}/doctors`, data);
export const deleteDoctorVisit = (id)   => del(`${BASE}/doctors/${id}`);

// ─── CALENDAR ────────────────────────────────────────────────────────────────
export const getCalendarEvents   = (month, year) => get(`${BASE}/calendar?month=${month}&year=${year}`);
export const addCalendarEvent    = (data)         => post(`${BASE}/calendar`, data);
export const deleteCalendarEvent = (id)           => del(`${BASE}/calendar/${id}`);

// ─── REPORTS ─────────────────────────────────────────────────────────────────
export const getReports   = ()     => get(`${BASE}/reports`);
export const addReport    = (data) => post(`${BASE}/reports`, data);
export const deleteReport = (id)   => del(`${BASE}/reports/${id}`);

// ─── USER PROFILE ────────────────────────────────────────────────────────────
export const getProfile = () =>
  get(`${BASE}/profile`);

export const saveProfile = (profile) =>
  post(`${BASE}/profile`, profile);

// ─── CHATBOT ───────────────────────────────────────────────────────────────
export const askChatbot = async (message) => {

  const response = await fetch(`${BASE}/chatbot/ask`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ message }),
  });

  return handle(response);
};




// import axios from "axios";

// const API = "http://localhost:5000/api/auth";

// export const getProfile = async () => {

//   const token = localStorage.getItem("token");

//   const response = await axios.get(
//     `${API}/profile`,
//     {
//       headers: {
//         Authorization: `Bearer ${token}`,
//       },
//     }
//   );

//   return response.data;
// };


// export const saveProfile = async (profile) => {

//   const token = localStorage.getItem("token");

//   const response = await axios.put(
//     `${API}/profile`,
//     profile,
//     {
//       headers: {
//         Authorization: `Bearer ${token}`,
//       },
//     }
//   );

//   return response.data;
// };