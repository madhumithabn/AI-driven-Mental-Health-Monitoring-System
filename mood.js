const express = require('express');
const Sentiment = require('sentiment');
const { readDB, writeDB } = require('./db');
const { authMiddleware } = require('./auth');

const sentiment = new Sentiment();
const router = express.Router();

// helper to interpret sentiment score into a mood
function interpretScore(score) {
  if (score >= 3) return 'very positive';
  if (score >= 1) return 'positive';
  if (score === 0) return 'neutral';
  if (score <= -3) return 'very negative';
  return 'negative';
}

function getMoodTips(mood) {
  const map = {
    'very positive': 'Great to hear! Keep doing activities that lift you and consider journaling to sustain this positivity.',
    positive: 'Nice! Maintain social connections, exercise and a balanced routine.',
    neutral: 'If you feel flat, try short walks, a healthy meal, or a quick chat with a friend.',
    negative: 'Consider relaxation, breathing exercises, and talking to someone you trust.',
    'very negative': 'If you feel overwhelmed, please contact a trusted person or seek professional support. If immediate danger, contact emergency services.'
  };
  return map[mood] || '';
}

function interpretBP(sys, dia) {
  // Based on simplified American Heart Association categories
  if (sys == null || dia == null) return { status: 'unknown', note: '' };
  if (sys < 90 || dia < 60) {
    return { status: 'low', note: 'Low blood pressure. You may feel dizzy or faint — consider sitting/lying down and seeking care if symptomatic.' };
  }
  if (sys < 120 && dia < 80) {
    return { status: 'normal', note: 'BP in normal range. Maintain healthy diet and activity.' };
  }
  if (sys < 130 && dia < 80) {
    return { status: 'elevated', note: 'Elevated BP. Monitor, reduce sodium, manage stress, and consult clinician if persists.' };
  }
  if ((sys >= 130 && sys < 140) || (dia >= 80 && dia < 90)) {
    return { status: 'hypertension stage 1', note: 'Hypertension stage 1. Lifestyle changes recommended; see a healthcare provider.' };
  }
  if (sys >= 140 || dia >= 90) {
    return { status: 'hypertension stage 2', note: 'Hypertension stage 2. Consider contacting your healthcare provider for evaluation and management.' };
  }
  return { status: 'unknown', note: '' };
}

function interpretSleep(hours) {
  if (hours == null || isNaN(hours)) return { status: 'unknown', note: '' };
  const h = Number(hours);
  if (h < 4) return { status: 'very short', note: 'Very short sleep — try to prioritize rest and consult a clinician if persistent.' };
  if (h < 6) return { status: 'short', note: 'Short sleep — aim for 7-9 hours for most adults.' };
  if (h <= 9) return { status: 'adequate', note: 'Sleep looks adequate. Keep a consistent schedule and good sleep hygiene.' };
  return { status: 'long', note: 'Long sleep — can be normal sometimes, but persistent long sleep may warrant evaluation.' };
}

function mergeTips(...pieces) {
  return pieces.filter(Boolean).join(' ');
}

// POST /mood
// Body: { text, startTime, endTime, bpSystolic, bpDiastolic, sleepHours }
router.post('/', authMiddleware, (req, res) => {
  const { text, startTime, endTime, bpSystolic, bpDiastolic, sleepHours } = req.body;
  if (!text) return res.status(400).json({ error: 'text required' });

  // compute typing speed (words per minute)
  const words = String(text).trim().split(/\s+/).filter(Boolean).length;
  const start = Number(startTime) || Date.now();
  const end = Number(endTime) || Date.now();
  let elapsedMinutes = (end - start) / 60000;
  if (elapsedMinutes <= 0) elapsedMinutes = 1 / 60; // treat as 1 second
  const wpm = Math.round(words / elapsedMinutes);

  // sentiment analysis (simple)
  const result = sentiment.analyze(text);
  const score = result.score; // positive/negative
  const mood = interpretScore(score);

  const moodTips = getMoodTips(mood);

  // BP & sleep interpretation
  const sysNum = bpSystolic != null && bpSystolic !== '' ? Number(bpSystolic) : null;
  const diaNum = bpDiastolic != null && bpDiastolic !== '' ? Number(bpDiastolic) : null;
  const sleepNum = sleepHours != null && sleepHours !== '' ? Number(sleepHours) : null;

  const bpInfo = interpretBP(sysNum, diaNum);
  const sleepInfo = interpretSleep(sleepNum);

  // Combine tips
  const tips = mergeTips(
    moodTips,
    bpInfo.note,
    sleepInfo.note
  );

  // supportive message (simple canned response)
  let support = '';
  if (mood === 'very positive' || mood === 'positive') {
    support = 'Nice to hear you are feeling good — keep it up! Reflecting on what made you feel this way can help sustain it.';
  } else if (mood === 'neutral') {
    support = 'Thanks for sharing. Small self-care actions (short walk, hydration, a chat) can help shift things.';
  } else {
    support = 'I\'m sorry you are feeling this way. Consider reaching out to a trusted person, taking a short calming break, or speaking with a professional if it continues.';
  }

  // add basic BP/sleep supportive guidance
  if (bpInfo.status === 'hypertension stage 2') {
    support += ' Your BP readings suggest high blood pressure — consider contacting a clinician.';
  } else if (bpInfo.status === 'low') {
    support += ' Your BP reading is low — if you feel unwell, seek immediate care.';
  }
  if (sleepInfo.status === 'very short' || sleepInfo.status === 'short') {
    support += ' Improving sleep may help mood and BP — try consistent sleep schedule and good sleep hygiene.';
  }

  // store entry
  const db = readDB();
  const entry = {
    id: Date.now().toString(),
    userId: req.user.id,
    username: req.user.username,
    text,
    score,
    mood,
    wpm,
    bp: { systolic: sysNum, diastolic: diaNum, status: bpInfo.status },
    sleepHours: sleepNum,
    sleepStatus: sleepInfo.status,
    createdAt: new Date().toISOString()
  };
  db.moods.push(entry);
  writeDB(db);

  res.json({
    mood,
    score,
    wpm,
    bp: entry.bp,
    sleepHours: entry.sleepHours,
    sleepStatus: entry.sleepStatus,
    tips,
    support,
    entryId: entry.id
  });
});

// GET /mood/history  - get user's entries
router.get('/history', authMiddleware, (req, res) => {
  const db = readDB();
  const entries = db.moods
    .filter(m => m.userId === req.user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ entries });
});

module.exports = router;