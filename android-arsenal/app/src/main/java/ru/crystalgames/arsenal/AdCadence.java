package ru.crystalgames.arsenal;

/** Frequency cap for ad-eligible navigation. Does not load or display ads. */
final class AdCadence {
    static final long FIRST_DELAY_MS = 75_000L;
    static final long REPEAT_DELAY_MS = 120_000L;
    private long anchorMs;
    private boolean attempted;
    private boolean actionSinceShow;

    AdCadence(long startedMs) { anchorMs = startedMs; }
    void onAction() { actionSinceShow = true; }

    boolean canShow(long nowMs) {
        return actionSinceShow && nowMs - anchorMs >= (attempted ? REPEAT_DELAY_MS : FIRST_DELAY_MS);
    }

    void onShown(long nowMs) {
        onFailure(nowMs);
        actionSinceShow = false;
    }

    void onFailure(long nowMs) {
        anchorMs = nowMs;
        attempted = true;
    }
}
