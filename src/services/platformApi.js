// SafeRoutes 2.0 - Platform API Service
import { authService } from './authService';

const rawApiBase = (import.meta.env?.VITE_API_BASE_URL || '/api').trim();
const normalizeApiBase = (url) => {
  const clean = (url || '/api').trim().replace(/\/+$/, '');
  if (clean.startsWith('http') && !clean.endsWith('/api')) {
    return `${clean}/api`;
  }
  return clean || '/api';
};
export const API_BASE = normalizeApiBase(rawApiBase);

// Centralized helper for authenticated and general API requests
async function request(endpoint, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = authService.getToken();
  if (token) {
    const cleanToken = token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim();
    if (cleanToken && cleanToken !== 'undefined' && cleanToken !== 'null') {
      headers['Authorization'] = `Bearer ${cleanToken}`;
    }
  }

  // Handle FormData vs JSON
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers
  });

  if (!res.ok) {
    // If 401 Unauthorized, token was missing, expired, or invalid
    if (res.status === 401) {
      console.warn(`[SafeRoutes API] 401 Unauthorized on ${endpoint}`);
      if (token) {
        authService.logout();
      }
    }

    const errorText = await res.text().catch(() => '');
    let parsed;
    try {
      parsed = JSON.parse(errorText);
    } catch {
      parsed = { detail: errorText || res.statusText };
    }
    const msg = parsed.detail || `Request failed with status ${res.status}`;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }

  return res.json();
}

// -----------------------------------------------------------------------------
// HAZARD REPORTS API
// -----------------------------------------------------------------------------
export const hazardApi = {
  getHazards(params = {}) {
    const q = new URLSearchParams(params).toString();
    return request(`/reports${q ? `?${q}` : ''}`);
  },

  getHazard(id) {
    return request(`/reports/${id}`);
  },

  createHazard(hazardData) {
    return request('/reports', {
      method: 'POST',
      body: JSON.stringify(hazardData)
    });
  },

  uploadHazardImage(hazardId, file) {
    const formData = new FormData();
    formData.append('file', file);
    return request(`/reports/${hazardId}/upload-image`, {
      method: 'POST',
      body: formData
    });
  },

  updateStatus(id, { status, assigned_department, resolution_notes }) {
    return request(`/reports/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, assigned_department, resolution_notes })
    });
  },

  upvote(id) {
    return request(`/reports/${id}/upvote`, {
      method: 'POST'
    });
  }
};

// -----------------------------------------------------------------------------
// CITIZEN COMPLAINTS API
// -----------------------------------------------------------------------------
export const complaintApi = {
  getComplaints(params = {}) {
    const q = new URLSearchParams(params).toString();
    return request(`/complaints${q ? `?${q}` : ''}`);
  },

  trackComplaint(trackingId) {
    return request(`/complaints/track/${encodeURIComponent(trackingId)}`);
  },

  createComplaint(data) {
    return request('/complaints', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  updateStatus(id, { status, priority, assigned_department, authority_remarks, after_image_url }) {
    return request(`/complaints/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, priority, assigned_department, authority_remarks, after_image_url })
    });
  }
};

// -----------------------------------------------------------------------------
// EMERGENCY SOS API
// -----------------------------------------------------------------------------
export const emergencyApi = {
  triggerSOS({ contact_name, contact_phone, latitude, longitude, location_name, emergency_type = 'Road Crash', description = '', severity = 'Critical' }) {
    return request('/emergency/trigger', {
      method: 'POST',
      body: JSON.stringify({
        contact_name,
        contact_phone,
        latitude,
        longitude,
        location_name,
        emergency_type,
        description,
        severity
      })
    });
  },

  getActiveEmergencies() {
    return request('/emergency/active');
  },

  getEmergencyHistory(limit = 20) {
    return request(`/emergency/history?limit=${limit}`);
  },

  updateStatus(id, { status, notes, vehicle_number, hospital_destination }) {
    return request(`/emergency/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes, vehicle_number, hospital_destination })
    });
  },

  cancelEmergency(id, reason = 'Accidental trigger reported by citizen') {
    return request(`/emergency/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  }
};

// -----------------------------------------------------------------------------
// SAFER ROUTE RECOMMENDATION API
// -----------------------------------------------------------------------------
export const routesApi = {
  getLandmarks() {
    return request('/routes/landmarks');
  },

  calculateSaferRoute({ origin, destination, origin_coords, dest_coords }) {
    return request('/routes/safer', {
      method: 'POST',
      body: JSON.stringify({ origin, destination, origin_coords, dest_coords })
    });
  }
};

// -----------------------------------------------------------------------------
// WEATHER & CORRIDOR RISK ALERTS API
// -----------------------------------------------------------------------------
export const weatherApi = {
  getCurrent() {
    return request('/weather/current');
  },

  getAlerts(activeOnly = true) {
    return request(`/weather/alerts?active_only=${activeOnly}`);
  },

  createAlert(alertData) {
    return request('/weather/alerts', {
      method: 'POST',
      body: JSON.stringify(alertData)
    });
  }
};

// -----------------------------------------------------------------------------
// AI ROAD DAMAGE DETECTION API
// -----------------------------------------------------------------------------
export const aiDamageApi = {
  detectDamage(file) {
    const formData = new FormData();
    formData.append('file', file);
    return request('/ai/road-damage/detect', {
      method: 'POST',
      body: formData
    });
  }
};

// -----------------------------------------------------------------------------
// BUDGET & RESOURCE ALLOCATION API
// -----------------------------------------------------------------------------
export const budgetApi = {
  getOverview() {
    return request('/budget/overview');
  },

  createRepairProject(data) {
    return request('/budget/repairs', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  updateRepairStatus(id, { status, actual_cost, contractor_name, completion_date }) {
    return request(`/budget/repairs/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, actual_cost, contractor_name, completion_date })
    });
  }
};

// -----------------------------------------------------------------------------
// TRAFFIC AUTHORITY MASTER DASHBOARD API
// -----------------------------------------------------------------------------
export const authorityApi = {
  getMasterStats() {
    return request('/authority/master-dashboard');
  },

  getAccidentHeatmap(limit = 100) {
    return request(`/authority/accident-heatmap?limit=${limit}`);
  }
};

// -----------------------------------------------------------------------------
// AI DECISION SUPPORT & RECOMMENDATIONS API
// -----------------------------------------------------------------------------
export const aiApi = {
  getInsights(datasetId = null, severityFilter = 'All', regenerate = false) {
    return request('/ai/insights', {
      method: 'POST',
      body: JSON.stringify({
        dataset_id: datasetId ? Number(datasetId) : null,
        severity_filter: severityFilter,
        include_recommendations: true,
        regenerate: !!regenerate
      })
    });
  },

  regenerate(datasetId = null, severityFilter = 'All') {
    return request('/ai/regenerate', {
      method: 'POST',
      body: JSON.stringify({
        dataset_id: datasetId ? Number(datasetId) : null,
        severity_filter: severityFilter,
        include_recommendations: true,
        regenerate: true
      })
    });
  }
};
