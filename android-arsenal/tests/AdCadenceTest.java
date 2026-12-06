package ru.crystalgames.arsenal;

public final class AdCadenceTest {
    private static void must(boolean condition, String reason) {
        if (!condition) throw new AssertionError(reason);
    }
    public static void main(String[] args) {
        AdCadence c = new AdCadence(1000);
        must(!c.canShow(301000), "No action, no ad");
        c.onAction();
        must(!c.canShow(75999), "Not at launch or before 75 seconds");
        must(c.canShow(76000), "First ad after 75 seconds");
        c.onShown(76000);
        c.onAction();
        must(!c.canShow(195999), "Repeat interval cannot be bypassed");
        must(c.canShow(196000), "Repeat after 120 seconds and an action");
        c.onShown(196000);
        must(!c.canShow(316000), "New action needed after each successful show");
        c.onAction();
        c.onFailure(316000);
        must(!c.canShow(435999), "A failed display cannot spam retries");
        must(c.canShow(436000), "Retry respects cap without dropping user's action");
        System.out.println("PASS: 8 interstitial timing checks");
    }
}
