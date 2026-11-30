import React, { useState, useEffect, useMemo } from 'react';
import {
  Lightbulb,
  MapPin,
  Activity,
  Calendar,
  Cloud,
  AlertTriangle,
  Info,
  Sparkles,
  RefreshCw,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Filter,
  CheckCircle2,
  Clock,
  Search,
  Cpu,
  Layers,
  ArrowRight,
  TrendingUp,
  FileCheck
} from 'lucide-react';
import { getAiSafetyInsights, regenerateAiRecommendations } from '../services/api';

export default function SafetyInsightsSection({ insights, datasetId = null, severityFilter = 'All' }) {
  const {
    hasData = false,
    totalCount = 0,
    observations = [],
  } = insights || {};

  const [aiData, setAiData] = useState(null);
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [aiError, setAiError] = useState('');
  const [activePriorityFilter, setActivePriorityFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSummaryExpanded, setIsSummaryExpanded] = useState(true);

  // Auto-fetch saved recommendations on mount or when dataset/severity changes
  useEffect(() => {
    let isMounted = true;

    async function loadSavedOrInitialRecommendations() {
      setIsLoadingAi(true);
      setAiError('');
      try {
        // Fetch saved recommendations (regenerate = false)
        const data = await getAiSafetyInsights(datasetId, severityFilter, false);
        if (isMounted) {
          if (data && data.success !== false) {
            setAiData(data);
          } else {
            setAiError(data?.error || 'Failed to retrieve recommendations from the AI analytics engine.');
          }
        }
      } catch (err) {
        if (isMounted) {
          console.warn('[SafetyInsights] Could not load saved recommendations:', err);
          // Don't show critical banner on initial passive fetch
        }
      } finally {
        if (isMounted) setIsLoadingAi(false);
      }
    }

    loadSavedOrInitialRecommendations();

    return () => {
      isMounted = false;
    };
  }, [datasetId, severityFilter]);

  // Generate / Regenerate Handler
  const handleGenerate = async (forceRegen = true) => {
    setIsLoadingAi(true);
    setAiError('');
    try {
      const data = await getAiSafetyInsights(datasetId, severityFilter, forceRegen);
      if (data && data.success === false) {
        setAiError(data.error || 'Gemini API synthesis failed. Check backend configuration.');
        setAiData(null);
      } else if (data && data.recommendations && data.recommendations.length > 0) {
        setAiData(data);
        setIsSummaryExpanded(true);
      } else {
        setAiData(data);
      }
    } catch (err) {
      setAiError('Could not connect to the backend AI service. Ensure FastAPI backend is running on http://127.0.0.1:8000.');
    } finally {
      setIsLoadingAi(false);
    }
  };

  const allRecommendations = aiData?.recommendations || [];

  // Filter recommendations by priority and location search
  const filteredRecommendations = useMemo(() => {
    return allRecommendations.filter((rec) => {
      const matchesPriority =
        activePriorityFilter === 'ALL' ||
        String(rec.priority).toUpperCase() === activePriorityFilter;

      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        (rec.location || '').toLowerCase().includes(q) ||
        (rec.title || '').toLowerCase().includes(q) ||
        (rec.problem || '').toLowerCase().includes(q) ||
        (rec.intervention || '').toLowerCase().includes(q);

      return matchesPriority && matchesSearch;
    });
  }, [allRecommendations, activePriorityFilter, searchQuery]);

  const uniqueLocations = useMemo(() => {
    const locs = new Set();
    allRecommendations.forEach((r) => {
      if (r.location) locs.add(r.location);
    });
    return Array.from(locs);
  }, [allRecommendations]);

  const getPriorityStyle = (priority) => {
    const p = String(priority).toUpperCase();
    if (p === 'CRITICAL') {
      return { bg: '#fee2e2', text: '#dc2626', border: '#fca5a5' };
    }
    if (p === 'HIGH') {
      return { bg: '#fef3c7', text: '#b45309', border: '#fcd34d' };
    }
    if (p === 'MEDIUM') {
      return { bg: '#e0f2fe', text: '#0284c7', border: '#bae6fd' };
    }
    return { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' };
  };

  const isGeminiSource = (source = '') => {
    return String(source).toLowerCase().includes('gemini');
  };

  return (
    <div className="ai-decision-support-module" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Action & Service Status Bar */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '10px',
          padding: '18px 22px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 4px 10px rgba(37,99,235,0.25)'
            }}
          >
            <Sparkles size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                AI Decision Support & Safety Recommendations
              </h2>
              {aiData?.source && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '12px',
                    background: isGeminiSource(aiData.source) ? 'rgba(37, 99, 235, 0.12)' : 'rgba(217, 119, 6, 0.12)',
                    color: isGeminiSource(aiData.source) ? '#2563eb' : '#b45309',
                    border: isGeminiSource(aiData.source) ? '1px solid rgba(37, 99, 235, 0.25)' : '1px solid rgba(217, 119, 6, 0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  {isGeminiSource(aiData.source) ? <Sparkles size={11} /> : <ShieldCheck size={11} />}
                  <span>{aiData.source}</span>
                </span>
              )}
            </div>
            <p style={{ margin: '3px 0 0 0', fontSize: '12px', color: '#64748b' }}>
              Synthesizing crash history, citizen hazards, road complaints, and live weather advisories across Chandigarh.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {aiData?.generated_at && (
            <div style={{ fontSize: '11px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Clock size={13} color="#94a3b8" />
              <span>Generated: {new Date(aiData.generated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
          )}

          <button
            onClick={() => handleGenerate(true)}
            disabled={isLoadingAi}
            style={{
              background: '#2563eb',
              color: '#ffffff',
              border: 'none',
              padding: '9px 16px',
              borderRadius: '6px',
              fontWeight: 700,
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: isLoadingAi ? 'not-allowed' : 'pointer',
              boxShadow: '0 2px 6px rgba(37,99,235,0.3)',
              transition: 'all 0.15s ease'
            }}
          >
            <RefreshCw size={14} className={isLoadingAi ? 'spin-icon' : ''} />
            <span>{isLoadingAi ? 'Analyzing Database...' : allRecommendations.length > 0 ? 'Regenerate Recommendations' : 'Generate AI Recommendations'}</span>
          </button>
        </div>
      </div>

      {/* Error Alert Banner */}
      {aiError && (
        <div
          style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            borderRadius: '8px',
            padding: '12px 16px',
            fontSize: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <AlertTriangle size={16} color="#dc2626" />
          <span>{aiError}</span>
        </div>
      )}

      {/* Metric Counters Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
        <div style={{ background: '#ffffff', padding: '14px 18px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Total Recommendations
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
            {allRecommendations.length}
          </div>
          <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
            Evidence-grounded proposals
          </div>
        </div>

        <div style={{ background: '#ffffff', padding: '14px 18px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#dc2626', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Critical Priority Sites
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#dc2626', marginTop: '4px' }}>
            {aiData?.critical_count ?? allRecommendations.filter((r) => String(r.priority).toUpperCase() === 'CRITICAL').length}
          </div>
          <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
            Immediate casualty risk
          </div>
        </div>

        <div style={{ background: '#ffffff', padding: '14px 18px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#b45309', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            High Priority Interventions
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#b45309', marginTop: '4px' }}>
            {aiData?.high_count ?? allRecommendations.filter((r) => String(r.priority).toUpperCase() === 'HIGH').length}
          </div>
          <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
            Collision & hazard clusters
          </div>
        </div>

        <div style={{ background: '#ffffff', padding: '14px 18px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#2563eb', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Database Evidence Points
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#2563eb', marginTop: '4px' }}>
            {(aiData?.supporting_metrics?.total_accidents || 0) + (aiData?.supporting_metrics?.total_active_hazards || 0) + (aiData?.supporting_metrics?.total_active_complaints || 0)}
          </div>
          <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
            Crashes, hazards & grievances
          </div>
        </div>
      </div>

      {/* Executive Summary Box */}
      {aiData?.executive_summary && (
        <div
          style={{
            background: 'linear-gradient(135deg, #0b1527 0%, #17243a 100%)',
            borderRadius: '8px',
            padding: '16px 20px',
            border: '1px solid #1e2d4a',
            color: '#ffffff'
          }}
        >
          <div
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
            onClick={() => setIsSummaryExpanded(!isSummaryExpanded)}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Cpu size={16} color="#60a5fa" />
              <strong style={{ fontSize: '13px', color: '#93c5fd', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Executive Safety Engineering Summary
              </strong>
            </div>
            <button style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
              {isSummaryExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>
          {isSummaryExpanded && (
            <p style={{ margin: '10px 0 0 0', fontSize: '13px', color: '#e2e8f0', lineHeight: 1.6 }}>
              {aiData.executive_summary}
            </p>
          )}
        </div>
      )}

      {/* Filter and Search Controls */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '8px',
          padding: '12px 16px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px'
        }}
      >
        {/* Priority Filter Tabs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', marginRight: '4px', textTransform: 'uppercase' }}>
            Priority:
          </span>
          {['ALL', 'CRITICAL', 'HIGH', 'MEDIUM'].map((pri) => {
            const isSel = activePriorityFilter === pri;
            return (
              <button
                key={pri}
                onClick={() => setActivePriorityFilter(pri)}
                style={{
                  background: isSel ? '#0f172a' : '#f1f5f9',
                  color: isSel ? '#ffffff' : '#475569',
                  border: 'none',
                  padding: '5px 10px',
                  borderRadius: '5px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.12s ease'
                }}
              >
                {pri}
              </button>
            );
          })}
        </div>

        {/* Location Search Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '9px' }} />
            <input
              type="text"
              placeholder="Search location or intervention..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                padding: '6px 10px 6px 30px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '12px',
                width: '240px',
                outline: 'none'
              }}
            />
          </div>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '11px', cursor: 'pointer' }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Recommendation Cards List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {/* Loading Skeletons */}
        {isLoadingAi && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {[1, 2, 3].map((sk) => (
              <div
                key={sk}
                style={{
                  background: '#ffffff',
                  borderRadius: '8px',
                  padding: '20px',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <div style={{ width: '40%', height: '18px', background: '#e2e8f0', borderRadius: '4px', animation: 'pulse 1.5s infinite' }} />
                  <div style={{ width: '80px', height: '18px', background: '#e2e8f0', borderRadius: '12px', animation: 'pulse 1.5s infinite' }} />
                </div>
                <div style={{ width: '60%', height: '14px', background: '#f1f5f9', borderRadius: '4px', marginBottom: '12px', animation: 'pulse 1.5s infinite' }} />
                <div style={{ width: '100%', height: '40px', background: '#f8fafc', borderRadius: '6px', animation: 'pulse 1.5s infinite' }} />
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!isLoadingAi && allRecommendations.length === 0 && (
          <div
            style={{
              background: '#ffffff',
              borderRadius: '8px',
              padding: '48px 24px',
              textAlign: 'center',
              border: '1px solid #e2e8f0'
            }}
          >
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                background: '#f1f5f9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px auto',
                color: '#64748b'
              }}
            >
              <Lightbulb size={28} />
            </div>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>
              No Safety Recommendations Generated Yet
            </h3>
            <p style={{ fontSize: '12px', color: '#64748b', maxWidth: '440px', margin: '0 auto 20px auto', lineHeight: 1.5 }}>
              Click the button below to have the SafeRoutes AI engine synthesize empirical crash patterns, active hazards, and citizen complaints into structured engineering interventions.
            </p>
            <button
              onClick={() => handleGenerate(true)}
              style={{
                background: '#2563eb',
                color: '#ffffff',
                border: 'none',
                padding: '9px 18px',
                borderRadius: '6px',
                fontWeight: 700,
                fontSize: '12px',
                cursor: 'pointer'
              }}
            >
              Generate AI Safety Analysis
            </button>
          </div>
        )}

        {/* No Filter Results State */}
        {!isLoadingAi && allRecommendations.length > 0 && filteredRecommendations.length === 0 && (
          <div style={{ background: '#ffffff', padding: '36px', textAlign: 'center', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
              No recommendations match the filter criteria (Priority: <strong>{activePriorityFilter}</strong>{searchQuery ? `, Search: "${searchQuery}"` : ''}).
            </p>
            <button
              onClick={() => { setActivePriorityFilter('ALL'); setSearchQuery(''); }}
              style={{ marginTop: '10px', background: 'none', border: 'none', color: '#2563eb', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
            >
              Reset Filters
            </button>
          </div>
        )}

        {/* Rendered Recommendation Cards */}
        {!isLoadingAi && filteredRecommendations.map((rec, idx) => {
          const pStyle = getPriorityStyle(rec.priority);
          const isGemini = isGeminiSource(rec.source);

          return (
            <div
              key={rec.id || idx}
              style={{
                background: '#ffffff',
                borderRadius: '8px',
                padding: '20px 22px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                transition: 'box-shadow 0.15s ease'
              }}
            >
              {/* Header: Title, Priority Badge, Source Badge */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        padding: '3px 8px',
                        borderRadius: '4px',
                        background: pStyle.bg,
                        color: pStyle.text,
                        border: `1px solid ${pStyle.border}`,
                        letterSpacing: '0.04em'
                      }}
                    >
                      {String(rec.priority).toUpperCase()}
                    </span>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                      {rec.title}
                    </h3>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px' }}>
                    <MapPin size={13} color="#2563eb" />
                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#2563eb' }}>
                      {rec.location}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: '10px',
                      background: isGemini ? 'rgba(37, 99, 235, 0.08)' : 'rgba(217, 119, 6, 0.08)',
                      color: isGemini ? '#2563eb' : '#b45309',
                      border: isGemini ? '1px solid rgba(37, 99, 235, 0.2)' : '1px solid rgba(217, 119, 6, 0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    {isGemini ? <Sparkles size={10} /> : <ShieldCheck size={10} />}
                    <span>{rec.source || (isGemini ? 'Gemini AI' : 'Rule-Based Fallback')}</span>
                  </span>
                </div>
              </div>

              {/* Problem Statement */}
              <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: '6px', borderLeft: '3px solid #64748b' }}>
                <strong style={{ fontSize: '11px', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: '2px' }}>
                  Problem Identified:
                </strong>
                <p style={{ margin: 0, fontSize: '12.5px', color: '#1e293b', lineHeight: 1.5 }}>
                  {rec.problem}
                </p>
              </div>

              {/* Empirical Database Evidence */}
              {rec.evidence && (
                <div style={{ fontSize: '12px', color: '#475569', display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                  <FileCheck size={14} color="#059669" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong style={{ color: '#0f172a' }}>Database Evidence: </strong>
                    <span>{rec.evidence}</span>
                  </div>
                </div>
              )}

              {/* Recommended Engineering Intervention */}
              <div style={{ background: 'rgba(37, 99, 235, 0.04)', padding: '12px 14px', borderRadius: '6px', border: '1px solid rgba(37, 99, 235, 0.15)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                  <TrendingUp size={14} color="#2563eb" />
                  <strong style={{ fontSize: '11px', color: '#2563eb', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Recommended Civil / Traffic Engineering Intervention:
                  </strong>
                </div>
                <p style={{ margin: 0, fontSize: '12.5px', color: '#0f172a', fontWeight: 500, lineHeight: 1.55 }}>
                  {rec.intervention}
                </p>
              </div>

              {/* Expected Outcome */}
              {rec.expected_outcome && (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', fontSize: '12px', color: '#065f46', background: '#f0fdf4', padding: '8px 12px', borderRadius: '6px', border: '1px solid #bbf7d0' }}>
                  <CheckCircle2 size={14} color="#059669" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong>Expected Outcome: </strong>
                    <span>{rec.expected_outcome}</span>
                  </div>
                </div>
              )}

              {/* Related Empirical Metrics Footer */}
              {rec.related_metrics && Object.keys(rec.related_metrics).length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '4px' }}>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>
                    Grounding Signals:
                  </span>
                  {Object.entries(rec.related_metrics).map(([k, v]) => (
                    <span
                      key={k}
                      style={{
                        fontSize: '10px',
                        background: '#f1f5f9',
                        color: '#475569',
                        padding: '2px 8px',
                        borderRadius: '10px',
                        fontWeight: 600
                      }}
                    >
                      {k.replace('_', ' ')}: <strong>{String(v)}</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
