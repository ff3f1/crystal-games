"""Revoke a license after a completed, independently verified full merchant refund.

Local authenticated operator only; this tool does not contact the provider or move money.
"""
import argparse
import re
import sqlite3
import time
from contextlib import closing
from pathlib import Path


def record_refund(db_path, invoice, mode, amount, reference):
    if mode not in ("test", "live"):
        raise ValueError("invalid mode")
    if type(invoice) is not int or not 1 <= invoice <= 9999999999999999:
        raise ValueError("invalid invoice")
    if type(amount) is not int or not 1 <= amount <= 99999999:
        raise ValueError("invalid amount in kopecks")
    if not isinstance(reference, str) or not re.fullmatch(r"[A-Za-z0-9._:-]{3,128}", reference):
        raise ValueError("invalid provider refund reference")
    # Open only the existing database; do not silently initialize another ledger.
    uri = Path(db_path).resolve().as_uri() + "?mode=rw"
    with closing(sqlite3.connect(uri, uri=True, timeout=10)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS confirmed_refunds (
            invoice INTEGER PRIMARY KEY,
            amount INTEGER NOT NULL,
            mode TEXT NOT NULL CHECK(mode IN ('test','live')),
            reference TEXT NOT NULL,
            recorded_at INTEGER NOT NULL,
            UNIQUE(mode, reference)
        )""")
        row = db.execute("SELECT mode,amount,state FROM orders WHERE id=?", (invoice,)).fetchone()
        if row is None or row[:2] != (mode, amount):
            raise ValueError("invoice, mode or full amount does not match")
        if row[2] == "refunded":
            old = db.execute("SELECT amount,mode,reference FROM confirmed_refunds WHERE invoice=?", (invoice,)).fetchone()
            if old == (amount, mode, reference):
                return "already_recorded"
            raise ValueError("refund already recorded with different evidence")
        if row[2] != "paid":
            raise ValueError("invoice not paid")
        db.execute("INSERT INTO confirmed_refunds VALUES(?,?,?,?,?)", (invoice, amount, mode, reference, int(time.time())))
        count = db.execute("UPDATE orders SET state='refunded' WHERE id=? AND state='paid'", (invoice,)).rowcount
        if count != 1:
            raise RuntimeError("concurrent update")
    return "recorded"


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--db", required=True)
    p.add_argument("--invoice", required=True, type=int)
    p.add_argument("--mode", required=True, choices=["test", "live"])
    p.add_argument("--amount-cents", required=True, type=int)
    p.add_argument("--confirmed-provider-ref", required=True)
    args = p.parse_args()
    try:
        print(record_refund(args.db, args.invoice, args.mode, args.amount_cents, args.confirmed_provider_ref))
    except (ValueError, sqlite3.Error) as e:
        p.exit(2, f"Refund not recorded: {e}\n")
