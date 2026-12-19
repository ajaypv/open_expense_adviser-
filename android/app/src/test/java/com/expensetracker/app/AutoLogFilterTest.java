package com.expensetracker.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** What the phone-side gate keeps and what it drops. The careful reading is tested in src/autolog/parser.test.ts. */
public class AutoLogFilterTest {
    private static boolean app(String title, String text) {
        return AutoLogFilter.keep(title, text, false);
    }

    private static boolean sms(String sender, String text) {
        return AutoLogFilter.keep(sender, text, true);
    }

    @Test
    public void keepsPaymentAlerts() {
        assertTrue(app("Paid ₹250 to Swiggy", "Payment successful"));
        assertTrue(app("You paid", "Rs.120 to Ravi Kumar"));
        assertTrue(app("Received ₹500", "from Ravi"));
        assertTrue(sms("VM-HDFCBK", "Rs.250.00 debited from A/c XX1234 on 12-12-26 to VPA swiggy@okaxis"));
        assertTrue(sms("AX-SBIUPI", "Dear UPI user A/C X1234 debited by 450.0 on date 12Dec26 trf to ZOMATO"));
    }

    @Test
    public void dropsCodesWhateverElseTheySay() {
        assertFalse(sms("VM-HDFCBK", "123456 is your OTP for transaction of Rs.500 at AMAZON. Do not share it."));
        assertFalse(app("Verification code", "Use 482913 to pay ₹1,000"));
    }

    @Test
    public void dropsNotificationsWithoutAnAmountOrAWordAboutMoney() {
        assertFalse(app("New message", "See you at 5"));
        assertFalse(app("Offer", "Flat ₹100 off on your next order"));
        assertFalse(app("Download complete", "photo.jpg"));
    }

    @Test
    public void keepsOutPrivateChatsFromTheMessagesApp() {
        assertFalse(sms("Ravi", "I paid ₹500 for the cab, send me your half"));
        assertFalse(sms("+91 98765 43210", "Rs 500 debited, send it back"));
        assertFalse(sms("Mom", "sent ₹200 to your account"));
        // A verified business shown by its name still passes when the words read like a bank's.
        assertTrue(sms("HDFC Bank", "Rs.250.00 debited from A/c XX1234 on 12-12-26 to VPA swiggy@okaxis"));
    }

    @Test
    public void cutsACardNumberToItsLastFourDigits() {
        assertEquals("Card XX4321 spent Rs 5", AutoLogFilter.minimise("Card 4111 1111 1111 4321 spent Rs 5", 100));
        assertEquals("Card XX4321 spent", AutoLogFilter.minimise("Card 4111111111114321 spent", 100));
        // A twelve-digit UPI reference is not a card number and stays, since the app uses it to tell two alerts apart.
        assertEquals("Ref 634512987654", AutoLogFilter.minimise("Ref 634512987654", 100));
    }

    @Test
    public void putsItOnOneLineAndCutsItShort() {
        assertEquals("a b c", AutoLogFilter.minimise("a\n  b  c ", 100));
        assertEquals(5, AutoLogFilter.minimise("abcdefghij", 5).length());
        assertEquals("", AutoLogFilter.minimise(null, 5));
    }
}
