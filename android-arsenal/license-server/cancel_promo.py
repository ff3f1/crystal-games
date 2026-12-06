"""Private operator CLI. Only use after Robokassa confirms the invoice is permanently unpayable."""
import argparse
import re
import sqlite3
import time
from contextlib import closing
from server import PROMO

def record_cancellation(dbpath, invoice, mode, provider_reference):
    if mode not in ("live", "test") or invoice <= 0 or not re.fullmatch(r"[A-Za-z0-9._:-]{3,128}", provider_reference):
        raise ValueError("Invalid invoice, mode or provider reference")
    with closing(sqlite3.connect(dbpath, timeout=10)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT mode,amount,state FROM orders WHERE id=?", (invoice,)).fetchone()
        if row != (mode, PROMO, "pending"):
            raise ValueError("Not a pending promotion invoice in the selected mode")
        existing = db.execute("SELECT provider_reference FROM cancelled_promos WHERE invoice=?", (invoice,)).fetchone()
        if existing:
            if existing[0] != provider_reference:
                raise ValueError("Different confirmation already recorded")
            return False
        db.execute("INSERT INTO cancelled_promos VALUES(?,?,?)", (invoice, provider_reference, int(time.time())))
        # Keep the original invoice for reconciliation, but release this buyer's slot and allow a fresh checkout.
        db.execute("UPDATE orders SET keyhash=? WHERE id=?", (f"cancelled:{invoice}", invoice))
        return True

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("database")
    p.add_argument("invoice", type=int)
    p.add_argument("mode", choices=["test", "live"])
    p.add_argument("provider_reference")
    p.add_argument("--provider-confirmed-final", action="store_true", required=True)
    a = p.parse_args()
    print("recorded" if record_cancellation(a.database, a.invoice, a.mode, a.provider_reference) else "already recorded")
