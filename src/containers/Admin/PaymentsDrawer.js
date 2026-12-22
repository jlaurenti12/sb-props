import React, { useEffect, useMemo, useState } from "react";
import { useMediaQuery } from "react-responsive";
import { db } from "../../services/firebase";
import {
  collection,
  doc,
  onSnapshot,
  writeBatch,
} from "firebase/firestore";
import {
  Button,
  Checkbox,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
} from "@heroui/react";
import { drawerMotion } from "../../data/drawerMotion";

const PROP_PRICE = 20;

const money = (amount) =>
  Number(amount).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Number.isInteger(Number(amount)) ? 0 : 2,
  });

const entryUid = (userField) => {
  if (!userField) return "";
  if (typeof userField === "string") return userField;
  return userField.id || "";
};

function PaymentsDrawer({ isOpen, onClose, year }) {
  const isMobile = useMediaQuery({ maxWidth: 768 });
  const placement = isMobile ? "bottom" : "right";
  const motionProps = useMemo(() => drawerMotion(placement), [placement]);
  const [squares, setSquares] = useState([]);
  const [entries, setEntries] = useState({});
  const [propEntries, setPropEntries] = useState([]);
  const [namesByUid, setNamesByUid] = useState({});
  const [squarePrice, setSquarePrice] = useState(10);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [removingUid, setRemovingUid] = useState(null);

  useEffect(() => {
    if (!year) return undefined;
    const unsubscribe = onSnapshot(collection(db, "games", year, "boxSquares"), (snapshot) => {
      setSquares(snapshot.docs.map((squareDoc) => ({ id: squareDoc.id, ...squareDoc.data() })));
    });
    return unsubscribe;
  }, [year]);

  useEffect(() => {
    if (!year) return undefined;
    const unsubscribe = onSnapshot(collection(db, "games", year, "boxEntries"), (snapshot) => {
      const next = {};
      snapshot.docs.forEach((entryDoc) => {
        next[entryDoc.id] = entryDoc.data();
      });
      setEntries(next);
    });
    return unsubscribe;
  }, [year]);

  useEffect(() => {
    if (!year) return undefined;
    const unsubscribe = onSnapshot(collection(db, "games", year, "propEntries"), (snapshot) => {
      setPropEntries(snapshot.docs.map((entryDoc) => ({ id: entryDoc.id, ref: entryDoc.ref, ...entryDoc.data() })));
    });
    return unsubscribe;
  }, [year]);

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "users"), (snapshot) => {
      const next = {};
      snapshot.docs.forEach((userDoc) => {
        next[userDoc.id] = userDoc.data()?.name || "";
      });
      setNamesByUid(next);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!year) return undefined;
    const unsubscribe = onSnapshot(doc(db, "games", year), (snapshot) => {
      const price = snapshot.data()?.boxPrice;
      setSquarePrice(typeof price === "number" ? price : 10);
    });
    return unsubscribe;
  }, [year]);

  useEffect(() => {
    if (!isOpen) setDraft({});
  }, [isOpen]);

  const people = useMemo(() => {
    const grouped = {};
    squares.forEach((square) => {
      if (!grouped[square.uid]) {
        grouped[square.uid] = {
          uid: square.uid,
          name: square.name || namesByUid[square.uid] || "Someone",
          squares: [],
          propEntries: [],
        };
      }
      grouped[square.uid].squares.push(square);
      if (square.name) grouped[square.uid].name = square.name;
    });
    propEntries.forEach((entry) => {
      const uid = entryUid(entry.user);
      if (!uid) return;
      if (!grouped[uid]) {
        grouped[uid] = { uid, name: namesByUid[uid] || "Someone", squares: [], propEntries: [] };
      }
      grouped[uid].propEntries.push(entry);
      if (!grouped[uid].name || grouped[uid].name === "Someone") {
        grouped[uid].name = namesByUid[uid] || grouped[uid].name;
      }
    });

    return Object.values(grouped)
      .map((person) => {
        const submitted = person.squares.filter((square) => square.submitted !== false).length;
        const paidCount = entries[person.uid]?.paidCount || 0;
        return {
          ...person,
          submitted,
          drafts: person.squares.length - submitted,
          boxesPaid: submitted > 0 && paidCount >= submitted,
          propsPaid: person.propEntries.length > 0 && person.propEntries.every((entry) => entry.paid === true),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [squares, entries, propEntries, namesByUid]);

  const statusFor = (person) => ({
    propsPaid: draft[person.uid]?.propsPaid ?? person.propsPaid,
    boxesPaid: draft[person.uid]?.boxesPaid ?? person.boxesPaid,
  });

  const dirty = people.some((person) => {
    const status = statusFor(person);
    return status.propsPaid !== person.propsPaid || status.boxesPaid !== person.boxesPaid;
  });

  const setPaid = (person, key, value) => {
    setDraft((current) => ({
      ...current,
      [person.uid]: {
        propsPaid: current[person.uid]?.propsPaid ?? person.propsPaid,
        boxesPaid: current[person.uid]?.boxesPaid ?? person.boxesPaid,
        [key]: value,
      },
    }));
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const batch = writeBatch(db);
      let writes = 0;
      people.forEach((person) => {
        const status = statusFor(person);
        if (person.propEntries.length > 0 && status.propsPaid !== person.propsPaid) {
          person.propEntries.forEach((entry) => {
            if (entry.paid === true) {
              if (!status.propsPaid) {
                batch.update(entry.ref, { paid: false });
                writes += 1;
              }
            } else if (status.propsPaid) {
              batch.update(entry.ref, { paid: true });
              writes += 1;
            }
          });
        }
        if (person.submitted > 0 && status.boxesPaid !== person.boxesPaid) {
          batch.set(
            doc(db, "games", year, "boxEntries", person.uid),
            {
              uid: person.uid,
              name: person.name,
              paidCount: status.boxesPaid ? person.submitted : 0,
            },
            { merge: true }
          );
          writes += 1;
        }
      });
      if (writes > 0) await batch.commit();
      setDraft({});
    } catch (err) {
      console.error(err);
      alert("Couldn't save payments.");
    } finally {
      setSaving(false);
    }
  };

  const removeSquares = async (person) => {
    if (!window.confirm(`Remove ${person.name}'s ${person.squares.length} squares? They'll open up on the board.`)) {
      return;
    }
    setRemovingUid(person.uid);
    try {
      const batch = writeBatch(db);
      person.squares.forEach((square) => {
        batch.delete(doc(db, "games", year, "boxSquares", square.id));
      });
      if (entries[person.uid]) batch.delete(doc(db, "games", year, "boxEntries", person.uid));
      await batch.commit();
      setDraft((current) => {
        const next = { ...current };
        delete next[person.uid];
        return next;
      });
    } catch (err) {
      console.error(err);
      alert("Couldn't remove that entry.");
    } finally {
      setRemovingUid(null);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      size={isMobile ? "2xl" : "md"}
      placement={placement}
      onClose={onClose}
      backdrop="blur"
      motionProps={motionProps}
      classNames={isMobile ? { base: "!max-h-[85vh] rounded-t-2xl" } : undefined}
    >
      <DrawerContent>
        {() => (
          <>
            <DrawerHeader>Payments</DrawerHeader>
            <DrawerBody>
              {people.length === 0 ? (
                <p className="text-sm text-default-500">No entries yet.</p>
              ) : (
                <ul className="flex flex-col">
                  {people.map((person) => {
                    const status = statusFor(person);
                    return (
                      <li key={person.uid} className="flex items-start justify-between gap-3 border-b border-default-200 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">{person.name}</p>
                          <div className="mt-2 flex flex-col gap-2">
                            {person.propEntries.length > 0 && (
                              <Checkbox
                                isSelected={status.propsPaid}
                                isDisabled={saving || removingUid != null}
                                onValueChange={(value) => setPaid(person, "propsPaid", value)}
                              >
                                Props {money(person.propEntries.length * PROP_PRICE)}
                              </Checkbox>
                            )}
                            {person.submitted > 0 && (
                              <Checkbox
                                isSelected={status.boxesPaid}
                                isDisabled={saving || removingUid != null}
                                onValueChange={(value) => setPaid(person, "boxesPaid", value)}
                              >
                                Boxes {money(person.submitted * squarePrice)}
                              </Checkbox>
                            )}
                            {person.drafts > 0 && (
                              <p className="text-xs text-default-500">
                                {person.drafts} not submitted
                              </p>
                            )}
                          </div>
                        </div>
                        {person.squares.length > 0 && (
                          <button
                            type="button"
                            className="shrink-0 text-xs text-default-400 hover:text-danger disabled:opacity-50"
                            disabled={saving || removingUid != null}
                            onClick={() => removeSquares(person)}
                          >
                            {removingUid === person.uid ? "Removing…" : "Remove"}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </DrawerBody>
            <DrawerFooter>
              <Button variant="flat" onPress={onClose} isDisabled={saving}>
                Cancel
              </Button>
              <Button color="primary" onPress={save} isLoading={saving} isDisabled={!dirty || saving}>
                Save
              </Button>
            </DrawerFooter>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}

export default PaymentsDrawer;
