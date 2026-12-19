// Emails people the day before a follow-up date, between 9 in the morning and midnight in India.
import mongoose from 'mongoose';
import Record from '../models/Record.js';
import User from '../models/User.js';
import { sendFollowUpEmail } from '../services/accountEmails.js';

const HOUR_MS = 60 * 60 * 1000;
// Follow-up dates are stored as midnight UTC, which is 5:30 in India.
const FROM_MS = 20.5 * HOUR_MS; // 9:00 the day before
const UNTIL_MS = 5.5 * HOUR_MS; // midnight

export const sendReminders = async (now = new Date()) => {
  const due = await Record.find({
    followUpDate: mongoose.trusted({
      $gt: new Date(+now + UNTIL_MS),
      $lte: new Date(+now + FROM_MS),
    }),
  })
    .select('user followUpDate')
    .lean();

  let failed = 0;
  for (const { _id, user, followUpDate } of due) {
    const account = await User.findOne({
      _id: user,
      emailVerified: true,
      remindersOff: mongoose.trusted({ $ne: true }),
    });
    if (!account) continue;

    // Marked before sending, so two servers can't both send it.
    const claimed = await Record.findOneAndUpdate(
      { _id, followUpDate, reminderSentFor: mongoose.trusted({ $ne: followUpDate }) },
      { reminderSentFor: followUpDate }
    );
    if (!claimed) continue;
    try {
      await sendFollowUpEmail(account, _id, followUpDate);
    } catch {
      failed += 1;
      await Record.updateOne({ _id }, { $unset: { reminderSentFor: 1 } });
    }
  }
  if (failed) throw new Error(`${failed} reminder(s) could not be sent`); // so the job is retried
};
