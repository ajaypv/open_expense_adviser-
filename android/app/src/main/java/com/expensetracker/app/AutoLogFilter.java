package com.expensetracker.app;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Auto-log, the Android side's first gate: decides whether a notification is even worth keeping for the app to read.
 *
 * Everything that fails these checks is dropped on the spot: it is never written to storage, never sent to the app, never logged.
 * The checks are deliberately blunt (an amount, a word about money, no one-time code); the careful reading is done by the parser in
 * the web app (src/autolog/parser.ts), which sees only what passes here. The only job of this file is to keep the pile of other
 * notifications, and above all a person's private chats, out of everything that follows.
 *
 * Plain Java with no Android classes, so it can be tested on a computer (AutoLogFilterTest).
 */
final class AutoLogFilter {
    private static final int FLAGS = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;

    /** An amount with a currency in front of it (₹250, Rs.250, INR 250, USD 12.50) ... */
    private static final Pattern AMOUNT = Pattern.compile("(?:\\u20B9|\\brs\\.?|\\binr|\\bus\\$|\\$|\\u20AC|\\u00A3|\\busd|\\beur|\\bgbp|\\baed|\\bsgd)\\s*\\d", FLAGS);
    /** ... or "debited by 450.0", which some banks write without a currency. */
    private static final Pattern BARE_AMOUNT = Pattern.compile("\\b(?:debited|credited|spent|withdrawn|deposited)\\s+(?:by|for|of|with)\\s+\\d", FLAGS);
    /** A word about money moving. */
    private static final Pattern MONEY_WORD = Pattern.compile(
        "\\b(?:debited|credited|spent|paid|sent|received|withdrawn|deposited|purchase[d]?|transferred|refund(?:ed)?|cashback|payment|txn|transaction)\\b", FLAGS);
    /** A one-time code, or a message about one. Never kept, whatever else it says. */
    private static final Pattern CODE = Pattern.compile("\\b(?:otp|one[- ]?time (?:password|pin|code)|verification code|passcode|cvv|mpin|do not share|never share)\\b", FLAGS);

    /** A bank's short sender id: "VM-HDFCBK", "AX-SBIUPI", "JD-ICICIT-S", "HDFCBK". A person shows as a name or a number. */
    private static final Pattern BANK_SENDER = Pattern.compile("^(?:[A-Z]{2}[-_])?[A-Z][A-Z0-9]{2,9}(?:[-_][A-Z])?$");
    /** A verified business can show as its full name ("HDFC Bank"); then the words themselves must read like a bank's. */
    private static final Pattern DEBIT_OR_CREDIT = Pattern.compile("\\b(?:debited|credited|spent|withdrawn|deposited)\\b", FLAGS);
    private static final Pattern ACCOUNT_CUE = Pattern.compile("\\b(?:a/c|acct?|account|card|upi|vpa)\\b|\\bx{1,}\\d{3,4}\\b|\\*{1,}\\d{3,4}", FLAGS);

    /** A card number: thirteen to nineteen digits, with spaces or dashes between groups. Kept only as its last four digits. */
    private static final Pattern CARD_NUMBER = Pattern.compile("(?<![\\d])(?:\\d[ -]?){12,18}\\d(?![\\d])");

    /** The most of a notification that is kept: a payment alert is a line or two. */
    static final int MAX_TITLE = 80;
    static final int MAX_TEXT = 400;

    private AutoLogFilter() {}

    /**
     * Whether a notification from an allowed app should be kept for the app to read.
     *
     * @param fromMessagesApp true for a messages app, where a person's private chats arrive too
     */
    static boolean keep(String title, String text, boolean fromMessagesApp) {
        String all = title + " " + text;
        if (CODE.matcher(all).find()) return false;
        if (!AMOUNT.matcher(all).find() && !BARE_AMOUNT.matcher(all).find()) return false;
        if (!MONEY_WORD.matcher(all).find()) return false;
        if (fromMessagesApp && !looksLikeBankMessage(title, text)) return false;
        return true;
    }

    /** Whether a message in a messages app is from a bank: its sender id, or failing that its own wording. Same rule as looksLikeBankSender in senders.ts. */
    static boolean looksLikeBankMessage(String title, String text) {
        if (BANK_SENDER.matcher(title.trim()).matches()) return true;
        return AMOUNT.matcher(text).find() && DEBIT_OR_CREDIT.matcher(text).find() && ACCOUNT_CUE.matcher(text).find();
    }

    /**
     * What is kept of the words: on one line, cut short, and a card number cut down to its last four digits ("XX4321"). Nothing here
     * is needed to understand a payment; it is only so that a copy that sits on the phone for a few seconds holds as little as it can.
     */
    static String minimise(String s, int max) {
        String line = s == null ? "" : s.replace('\u00A0', ' ').replaceAll("\\s+", " ").trim();
        // (Matcher.replaceAll with a function needs Android 14, so the loop is written out.)
        Matcher m = CARD_NUMBER.matcher(line);
        StringBuffer out = new StringBuffer();
        while (m.find()) {
            String digits = m.group().replaceAll("\\D", "");
            m.appendReplacement(out, "XX" + digits.substring(digits.length() - 4));
        }
        m.appendTail(out);
        line = out.toString();
        return line.length() > max ? line.substring(0, max) : line;
    }
}
