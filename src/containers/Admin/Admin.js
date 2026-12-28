import React, { useEffect, useRef, useState } from "react";
import { useAuthState } from "react-firebase-hooks/auth";
import { auth, db } from "../../services/firebase.js";
import { useNavigate, NavLink } from "react-router-dom";
import {
  getDocs,
  collection,
  addDoc,
  query,
  where,
  updateDoc,
  getDoc,
  doc,
  orderBy,
  deleteField,
  writeBatch,
} from "firebase/firestore";
import {
  Form,
  Input,
  Button,
  Chip,
  Switch,
  Spinner,
  Skeleton,
  Select,
  SelectItem,
  Table,
  TableHeader,
  TableBody,
  TableColumn,
  TableRow,
  TableCell,
} from "@heroui/react";
import QuestionDrawer from "./QuestionDrawer.js";
import PaymentsDrawer from "./PaymentsDrawer.js";
import { IoPencil, IoReorderThree } from "react-icons/io5";
import { NFL_TEAMS, TeamSwatch, canonicalTeamName, findTeam, teamAbbreviation, teamChoiceUpdate } from "../../data/nflTeams";
import { BOX_QUARTERS } from "../../data/boxQuarters";
import { findEspnGame } from "../../data/espnScores";

function useMatchMedia(query) {
  const [matches, setMatches] = useState(
    () => (typeof window !== "undefined" ? window.matchMedia(query).matches : false)
  );
  useEffect(() => {
    const mql = window.matchMedia(query);
    const update = () => setMatches(mql.matches);
    update();
    mql.addEventListener("change", update);
    window.addEventListener("resize", update);
    return () => {
      mql.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, [query]);
  return matches;
}

function arrayMove(arr, fromIndex, toIndex) {
  const copy = [...arr];
  const [removed] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, removed);
  return copy;
}

function Admin({ year }) {
  const navigate = useNavigate();
  const currentYear = year ?? "2027";
  const isMobile = useMatchMedia("(max-width: 639px)");

  // For questions
  const [questionList, setQuestionList] = useState([]);
  const [followTeams, setFollowTeams] = useState(false);
  const [questionNotice, setQuestionNotice] = useState("");
  const questionsCollectionRef = collection(db, "games", currentYear, "propQuestions");

  const getQuestionList = async () => {
    try {
      const data = await getDocs(
        query(questionsCollectionRef, orderBy("order"))
      );
      const filteredData = data.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id,
      }));
      setQuestionList(filteredData);
    } catch (err) {
      console.error(err);
    }
  };

  const onSubmitQuestion = async (prompt, choices, useTeams, leftAbbr, topAbbr) => {
    let choiceList;
    if (useTeams) {
      if (!leftAbbr || !topAbbr || leftAbbr === topAbbr) {
        setQuestionNotice("Pick two different teams before adding a question that follows them.");
        return false;
      }
      choiceList = [leftAbbr, topAbbr];
    } else {
      choiceList = choices.split(",");
    }
    const question = {
      prompt: prompt,
      choices: choiceList,
      correctChoice: null,
      order: questionList.length + 1,
    };
    if (useTeams) question.teamChoices = true;
    let saved = false;
    await runPending("question", async () => {
      try {
        await addDoc(questionsCollectionRef, question);
        setQuestionNotice("");
        setFollowTeams(false);
        getQuestionList();
        saved = true;
      } catch (err) {
        console.error(err);
      }
    });
    return saved;
  };

  // For drawer
  const [selectedQuestion, setSelectedQuestion] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isPaymentsOpen, setIsPaymentsOpen] = useState(false);

  const openDrawer = (question) => {
    setSelectedQuestion(question);
    setIsDrawerOpen(true);
    getQuestionList();
  };

  const closeDrawer = () => {
    setIsDrawerOpen(false);
    getQuestionList();
  };

  const [draggedId, setDraggedId] = useState(null);
  const [dropTargetId, setDropTargetId] = useState(null);

  const handleDragStart = (id) => setDraggedId(id);
  const handleDragOver = (id) => setDropTargetId(id);
  const handleDragLeave = () => setDropTargetId(null);
  const handleDragEnd = () => {
    setDraggedId(null);
    setDropTargetId(null);
  };

  const handleDrop = async (draggedId, dropTargetId) => {
    setDraggedId(null);
    setDropTargetId(null);
    if (draggedId === dropTargetId) return;

    const oldIndex = questionList.findIndex((q) => q.id === draggedId);
    const newIndex = questionList.findIndex((q) => q.id === dropTargetId);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(questionList, oldIndex, newIndex);
    const withNewOrder = reordered.map((q, i) => ({ ...q, order: i + 1 }));
    setQuestionList(withNewOrder);

    try {
      const questionsRef = collection(db, "games", currentYear, "propQuestions");
      await Promise.all(
        withNewOrder.map((q) =>
          updateDoc(doc(questionsRef, q.id), { order: q.order })
        )
      );
    } catch (err) {
      console.error(err);
      getQuestionList();
    }
  };

  // For game status
  const [gameStarted, setGameStarted] = useState();
  const [gameOver, setGameOver] = useState();
  const [propsEnabled, setPropsEnabled] = useState(true);
  const [boxesEnabled, setBoxesEnabled] = useState(false);
  const [numbersDrawn, setNumbersDrawn] = useState(false);
  const [rowTeam, setRowTeam] = useState("");
  const [colTeam, setColTeam] = useState("");
  const [teamNotice, setTeamNotice] = useState("");
  const [quarterScores, setQuarterScores] = useState({
    q1: ["", ""],
    half: ["", ""],
    q3: ["", ""],
    final: ["", ""],
  });
  const [scoreNotice, setScoreNotice] = useState("");
  const [pullNotice, setPullNotice] = useState("");
  const [finalScore, setFinalScore] = useState(null);
  const [finalScoreDraft, setFinalScoreDraft] = useState("");
  const statusDoc = doc(db, "games", currentYear);
  const [pending, setPending] = useState(null);
  const pendingRef = useRef(null);

  const runPending = async (key, work) => {
    if (pendingRef.current) return false;
    pendingRef.current = key;
    setPending(key);
    try {
      await work();
      return true;
    } finally {
      pendingRef.current = null;
      setPending(null);
    }
  };

  const getGameStatus = async () => {
    const docSnap = await getDoc(statusDoc);
    const data = docSnap.data() || {};
    setGameStarted(data.gameStatus);
    setGameOver(data.gameOver);
    setPropsEnabled(data.propsEnabled !== false);
    setBoxesEnabled(data.boxesEnabled === true);
    setNumbersDrawn(
      Array.isArray(data.boxRowNumbers) &&
        data.boxRowNumbers.length === 10 &&
        Array.isArray(data.boxColNumbers) &&
        data.boxColNumbers.length === 10
    );
    setRowTeam(canonicalTeamName(data.boxRowTeam));
    setColTeam(canonicalTeamName(data.boxColTeam));
    const savedScores = data.boxQuarterScores;
    const nextScores = { q1: ["", ""], half: ["", ""], q3: ["", ""], final: ["", ""] };
    if (savedScores && typeof savedScores === "object") {
      BOX_QUARTERS.forEach((quarter) => {
        const entry = savedScores[quarter.id];
        if (entry && Number.isInteger(entry.row) && Number.isInteger(entry.col)) {
          nextScores[quarter.id] = [String(entry.row), String(entry.col)];
        }
      });
    }
    setQuarterScores(nextScores);
    setFinalScore(data.finalScore != null ? data.finalScore : null);
    setFinalScoreDraft(data.finalScore != null && data.finalScore !== "" ? String(data.finalScore) : "");
  };

  const changePropsEnabled = async (enabled) => {
    await runPending("props", async () => {
      await updateDoc(statusDoc, { propsEnabled: enabled });
      setPropsEnabled(enabled);
    });
  };

  const shuffledDigits = () => {
    const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = digits.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [digits[i], digits[j]] = [digits[j], digits[i]];
    }
    return digits;
  };

  const changeBoxesEnabled = async (enabled) => {
    await runPending("boxes", async () => {
      const next = { boxesEnabled: enabled };
      if (enabled && gameStarted) {
        next.boxesStatus = "locked";
        if (!numbersDrawn) {
          next.boxRowNumbers = shuffledDigits();
          next.boxColNumbers = shuffledDigits();
        }
      }
      await updateDoc(statusDoc, next);
      setBoxesEnabled(enabled);
      if (enabled && gameStarted && !numbersDrawn) {
        setNumbersDrawn(true);
      }
    });
  };

  const saveBoxTeams = async () => {
    const left = rowTeam.trim();
    const top = colTeam.trim();
    await runPending("teams", async () => {
      await updateDoc(statusDoc, {
        boxRowTeam: left || deleteField(),
        boxColTeam: top || deleteField(),
      });
      setRowTeam(left);
      setColTeam(top);

      const leftAbbr = teamAbbreviation(left);
      const topAbbr = teamAbbreviation(top);
      if (!leftAbbr || !topAbbr || leftAbbr === topAbbr) {
        setTeamNotice("Teams saved. Pick two different teams to fill the prop choices.");
        return;
      }

      const questionsRef = collection(db, "games", currentYear, "propQuestions");
      const snapshot = await getDocs(questionsRef);
      const batch = writeBatch(db);
      let matched = 0;
      let updated = 0;
      snapshot.docs.forEach((questionDoc) => {
        const next = teamChoiceUpdate({ id: questionDoc.id, ...questionDoc.data() }, left, top);
        if (!next) return;
        matched += 1;
        if (!next.changed) return;
        const { changed, ...fields } = next;
        batch.update(questionDoc.ref, fields);
        updated += 1;
      });
      if (updated > 0) await batch.commit();
      setTeamNotice(
        updated > 0
          ? `Teams saved. ${updated} ${updated === 1 ? "question now uses" : "questions now use"} ${leftAbbr} and ${topAbbr}.`
          : matched > 0
            ? `Teams saved. Those questions already use ${leftAbbr} and ${topAbbr}.`
            : "Teams saved. No prop questions were using the two teams."
      );
      getQuestionList();
    });
  };

  const saveQuarterScores = async () => {
    const next = {};
    for (const quarter of BOX_QUARTERS) {
      const [rowValue, colValue] = quarterScores[quarter.id];
      const rowBlank = rowValue.trim() === "";
      const colBlank = colValue.trim() === "";
      if (rowBlank && colBlank) continue;
      if (rowBlank || colBlank || !/^\d+$/.test(rowValue.trim()) || !/^\d+$/.test(colValue.trim())) {
        setScoreNotice(`Enter both scores for ${quarter.label}, or clear both.`);
        return;
      }
      next[quarter.id] = { row: Number(rowValue.trim()), col: Number(colValue.trim()) };
    }
    setScoreNotice("");
    await runPending("scores", async () => {
      await updateDoc(statusDoc, {
        boxQuarterScores: Object.keys(next).length > 0 ? next : deleteField(),
      });
    });
  };

  const clearQuarterScores = async () => {
    if (!window.confirm("Clear the quarter scores? Winners go back to upcoming.")) return;
    await runPending("clearScores", async () => {
      setScoreNotice("");
      await updateDoc(statusDoc, { boxQuarterScores: deleteField() });
      setQuarterScores({ q1: ["", ""], half: ["", ""], q3: ["", ""], final: ["", ""] });
    });
  };

  const changeStatus = async () => {
    await runPending("status", async () => {
      if (gameStarted === true) {
        const next = { gameStatus: false };
        if (boxesEnabled) {
          next.boxesStatus = "open";
          next.boxRowNumbers = deleteField();
          next.boxColNumbers = deleteField();
        }
        await updateDoc(statusDoc, next);
        if (boxesEnabled) setNumbersDrawn(false);
      } else {
        const next = { gameStatus: true };
        if (boxesEnabled) {
          next.boxesStatus = "locked";
          if (!numbersDrawn) {
            next.boxRowNumbers = shuffledDigits();
            next.boxColNumbers = shuffledDigits();
          }
        }
        await updateDoc(statusDoc, next);
        if (boxesEnabled) setNumbersDrawn(true);
      }
      getGameStatus();
    });
  };

  const changeEnd = async () => {
    await runPending("end", async () => {
      gameOver === true
        ? await updateDoc(statusDoc, { gameOver: false })
        : await updateDoc(statusDoc, { gameOver: true });
      getGameStatus();
    });
  };

  const saveFinalScore = async () => {
    const value = finalScoreDraft.trim();
    if (value === "") return;
    await runPending("final", async () => {
      await updateDoc(statusDoc, { finalScore: value });
      setFinalScore(value);
      setFinalScoreDraft(value);
    });
  };

  const quarterFilled = (id) => {
    const [rowValue, colValue] = quarterScores[id] || ["", ""];
    return String(rowValue).trim() !== "" || String(colValue).trim() !== "";
  };

  const pullScores = async () => {
    setPullNotice("");
    setScoreNotice("");
    await runPending("pull", async () => {
      try {
        const game = await findEspnGame(rowTeam, colTeam, currentYear);
        if (!game) {
          setPullNotice("Couldn't read that game.");
          return;
        }

        const nextScores = { ...quarterScores };
        const savedQuarters = {};
        BOX_QUARTERS.forEach((quarter) => {
          const [rowValue, colValue] = quarterScores[quarter.id];
          if (quarterFilled(quarter.id) && /^\d+$/.test(String(rowValue).trim()) && /^\d+$/.test(String(colValue).trim())) {
            savedQuarters[quarter.id] = {
              row: Number(String(rowValue).trim()),
              col: Number(String(colValue).trim()),
            };
          }
        });

        const filled = [];
        const waiting = [];
        BOX_QUARTERS.forEach((quarter) => {
          const pulled = game.quarters[quarter.id];
          if (quarterFilled(quarter.id)) return;
          if (!pulled) {
            waiting.push(quarter.label);
            return;
          }
          savedQuarters[quarter.id] = pulled;
          nextScores[quarter.id] = [String(pulled.row), String(pulled.col)];
          filled.push(`${quarter.label} ${pulled.row}–${pulled.col}`);
        });

        const writes = {};
        if (boxesEnabled && filled.length > 0) {
          writes.boxQuarterScores = savedQuarters;
        }

        let filledFinal = false;
        const finalEmpty = (finalScore == null || finalScore === "") && finalScoreDraft.trim() === "";
        if (game.finalScore != null && finalEmpty) {
          writes.finalScore = game.finalScore;
          filledFinal = true;
        }

        if (Object.keys(writes).length > 0) await updateDoc(statusDoc, writes);
        if (boxesEnabled) setQuarterScores(nextScores);
        if (filledFinal) {
          setFinalScore(game.finalScore);
          setFinalScoreDraft(String(game.finalScore));
        }

        const parts = [];
        if (filled.length > 0) parts.push(`${filled.join(". ")} saved.`);
        if (filledFinal) parts.push(`Final score ${game.finalScore} saved.`);
        if (waiting.length > 0 && !game.progress.final) {
          parts.push(`${waiting.join(", ")} ${waiting.length === 1 ? "is" : "are"} still in progress.`);
        }
        if (parts.length === 0) {
          parts.push(
            game.progress.final
              ? "Those scores are already filled in."
              : "No finished quarter is ready to save yet."
          );
        }
        setPullNotice(parts.join(" "));
      } catch (err) {
        console.error(err);
        setPullNotice(err.message || "Couldn't pull scores.");
      }
    });
  };

  const clearFinalScore = async () => {
    if (finalScore == null || finalScore === "") {
      setFinalScoreDraft("");
      return;
    }
    if (!window.confirm("Clear the final score?")) return;
    await runPending("clearFinal", async () => {
      await updateDoc(statusDoc, { finalScore: deleteField() });
      setFinalScore(null);
      setFinalScoreDraft("");
    });
  };

  const populate2027CorrectChoices = async () => {
    if (
      !window.confirm(
        "Set correctChoice to the first choice for every 2027 question only. 2026 data will not be touched. Continue?"
      )
    )
      return;
    await runPending("populate", async () => {
      try {
        const targetRef = collection(db, "games", "2027", "propQuestions");
        const snapshot = await getDocs(query(targetRef, orderBy("order")));
        let updated = 0;
        for (const d of snapshot.docs) {
          const data = d.data();
          const choices = Array.isArray(data.choices) ? data.choices : data.choices ? [data.choices] : [];
          const firstChoice = choices.length > 0 ? String(choices[0]).trim() : null;
          await updateDoc(doc(targetRef, d.id), { correctChoice: firstChoice });
          updated++;
        }
        alert(`Set correct choice (first choice) for ${updated} 2027 questions.`);
        if (currentYear === "2027") getQuestionList();
      } catch (err) {
        console.error(err);
        alert("Failed: " + err.message);
      }
    });
  };

  const clear2027CorrectChoices = async () => {
    if (
      !window.confirm(
        "Set correctChoice to null for every 2027 question only. 2026 data will not be touched. Continue?"
      )
    )
      return;
    await runPending("clearCorrect", async () => {
      try {
        const targetRef = collection(db, "games", "2027", "propQuestions");
        const snapshot = await getDocs(query(targetRef, orderBy("order")));
        for (const d of snapshot.docs) {
          await updateDoc(doc(targetRef, d.id), { correctChoice: null });
        }
        alert(`Cleared correct choice from ${snapshot.docs.length} 2027 questions.`);
        if (currentYear === "2027") getQuestionList();
      } catch (err) {
        console.error(err);
        alert("Failed: " + err.message);
      }
    });
  };

  // for checking admin status
  const [user, loading] = useAuthState(auth);
  const [isAdmin, setIsAdmin] = useState(false);
  const [pageReady, setPageReady] = useState(false);

  const fetchUserStatus = async () => {
    try {
      const q = query(collection(db, "users"), where("uid", "==", user.uid));
      const doc = await getDocs(q);
      const snapshot = doc.docs[0];
      const data = snapshot?.data();
      setIsAdmin(data?.isAdmin === true);
    } catch (err) {
      console.error(err);
      setIsAdmin(false);
      alert("An error occured while fetching user data");
    }
  };

  useEffect(() => {
    if (loading) return;
    if (!user) return navigate("/");

    let cancelled = false;
    setPageReady(false);
    setSelectedQuestion(null);

    Promise.all([
      fetchUserStatus(),
      getQuestionList(),
      getGameStatus().catch((err) => {
        console.error(err);
      }),
    ]).finally(() => {
      if (!cancelled) setPageReady(true);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, currentYear]);

  const leftAbbr = teamAbbreviation(rowTeam);
  const topAbbr = teamAbbreviation(colTeam);
  const teamChoicePreview =
    leftAbbr && topAbbr && leftAbbr !== topAbbr ? `${leftAbbr}, ${topAbbr}` : "";

  return (
    <div className="flex flex-col items-center px-4 sm:px-6 w-full min-w-0 pb-8">
      {!pageReady ? (
        <div className="space-y-6 sm:space-y-8 max-w-5xl w-full">
          <section>
            <h2 className="text-lg font-semibold mb-4 text-foreground">
              Game management
            </h2>
            <Skeleton className="rounded-xl">
              <div className="rounded-xl bg-default-50 p-4 sm:p-6">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="h-12 w-full rounded-lg bg-default-200 sm:max-w-[220px]" />
                  <div className="h-12 w-full rounded-lg bg-default-200 sm:max-w-[220px]" />
                  <div className="h-10 w-28 rounded-lg bg-default-200" />
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  <div className="h-10 w-28 rounded-lg bg-default-200" />
                  <div className="h-10 w-28 rounded-lg bg-default-200" />
                  <div className="h-10 w-36 rounded-lg bg-default-200" />
                </div>
              </div>
            </Skeleton>
          </section>

          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <section>
              <h2 className="text-lg font-semibold mb-4 text-foreground">
                Props
              </h2>
              <Skeleton className="rounded-xl">
                <div className="rounded-xl bg-default-50 p-4 sm:p-6">
                  <div className="h-7 w-44 rounded-lg bg-default-200" />
                  <div className="mt-3 h-3 w-64 max-w-full rounded-lg bg-default-200" />
                </div>
              </Skeleton>
            </section>
            <section>
              <h2 className="text-lg font-semibold mb-4 text-foreground">
                Boxes
              </h2>
              <Skeleton className="rounded-xl">
                <div className="rounded-xl bg-default-50 p-4 sm:p-6">
                  <div className="h-7 w-44 rounded-lg bg-default-200" />
                  <div className="mt-3 h-3 w-72 max-w-full rounded-lg bg-default-200" />
                </div>
              </Skeleton>
            </section>
          </div>

          <section>
            <h2 className="text-lg font-semibold mb-4 text-foreground">
              Questions
            </h2>
            <Skeleton className="rounded-xl mb-4">
              <div className="rounded-xl bg-default-50 p-4 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row">
                  <div className="h-14 flex-1 rounded-lg bg-default-200" />
                  <div className="h-14 flex-1 rounded-lg bg-default-200" />
                  <div className="h-14 w-36 rounded-lg bg-default-200" />
                </div>
                <div className="mt-4 h-7 w-56 rounded-lg bg-default-200" />
              </div>
            </Skeleton>
            <Skeleton className="rounded-xl">
              <div className="h-64 rounded-xl bg-default-100" />
            </Skeleton>
          </section>
        </div>
      ) : isAdmin ? (
        <div className="space-y-6 sm:space-y-8 max-w-5xl w-full">
          <section>
            <h2 className="text-lg font-semibold mb-4 text-foreground">
              Game management
            </h2>
            <div className="rounded-xl overflow-hidden bg-default-50 p-4 sm:p-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                {[
                  ["Left team", rowTeam, setRowTeam],
                  ["Top team", colTeam, setColTeam],
                ].map(([label, value, setValue]) => (
                  <Select
                    key={label}
                    size="sm"
                    label={label}
                    placeholder="Select a team"
                    selectedKeys={value ? [value] : []}
                    onSelectionChange={(keys) => {
                      const next = Array.from(keys)[0];
                      setValue(!next || next === "none" ? "" : String(next));
                    }}
                    startContent={value ? <TeamSwatch name={value} /> : null}
                    className="w-full sm:max-w-[220px]"
                  >
                    {[
                      { name: "none", city: "", label: "None" },
                      ...(value && !findTeam(value) ? [{ name: value, city: "", label: value }] : []),
                      ...NFL_TEAMS.map((team) => ({ ...team, label: `${team.city} ${team.name}` })),
                    ].map((team) => (
                      <SelectItem key={team.name} textValue={team.label}>
                        <span className="flex items-center gap-2">
                          <TeamSwatch name={team.name} />
                          {team.label}
                        </span>
                      </SelectItem>
                    ))}
                  </Select>
                ))}
                <Button variant="flat" onPress={saveBoxTeams} isLoading={pending === "teams"} isDisabled={pending != null && pending !== "teams"}>
                  Save teams
                </Button>
              </div>
              <p className="text-xs text-default-500 mt-3">
                Left is that team’s score. Top is the other team’s score. Saving also fills prop questions whose choices are the two teams: left team first, top team second.
              </p>
              {teamNotice && <p className="text-xs text-default-500 mt-2">{teamNotice}</p>}
              <div className="mt-6 pt-6 border-t border-default-200 flex flex-wrap gap-3 sm:gap-4 items-center">
                {gameStarted ? (
                  <Button onPress={() => changeStatus()} isLoading={pending === "status"} isDisabled={pending != null && pending !== "status"}>Unstart Game</Button>
                ) : (
                  <Button onPress={() => changeStatus()} color="secondary" isLoading={pending === "status"} isDisabled={pending != null && pending !== "status"}>
                    Start Game
                  </Button>
                )}

                {gameOver ? (
                  <Button onPress={() => changeEnd()} isLoading={pending === "end"} isDisabled={pending != null && pending !== "end"}>Unfinish Game</Button>
                ) : gameStarted ? (
                  <Button onPress={() => changeEnd()} color="secondary" isLoading={pending === "end"} isDisabled={pending != null && pending !== "end"}>
                    End Game
                  </Button>
                ) : (
                  <></>
                )}
                <Button color="secondary"variant="bordered" onPress={() => setIsPaymentsOpen(true)}>
                  Manage payments
                </Button>
              </div>
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <section>
            <h2 className="text-lg font-semibold mb-4 text-foreground">
              Props
            </h2>
            <div className="rounded-xl overflow-hidden bg-default-50 p-4 sm:p-6">
            <div className="flex items-center gap-3">
              <Switch
                isSelected={propsEnabled}
                onValueChange={changePropsEnabled}
                isDisabled={pending != null}
              >
                Props for this year
              </Switch>
              {pending === "props" && <Spinner size="sm" />}
            </div>
            <p className="text-xs text-default-500 mt-2">
              Shows props on the season page for this year.
            </p>
            {gameStarted && (
            <div className="mt-6 pt-6 border-t border-default-200 flex flex-col items-start w-full min-w-0">
              <h3 className="text-sm font-medium text-default-600 mb-3">
                Final score (tiebreaker)
              </h3>
              <Input
                size="sm"
                type="number"
                label="Final score"
                labelPlacement="inside"
                value={finalScoreDraft}
                onValueChange={setFinalScoreDraft}
                className="w-[120px]"
              />
              <div className="mt-4 flex gap-2">
                <Button
                  size="sm"
                  variant="flat"
                  onPress={saveFinalScore}
                  isLoading={pending === "final"}
                  isDisabled={pending != null && pending !== "final"}
                >
                  Save
                </Button>
                <Button
                  size="sm"
                  variant="flat"
                  onPress={clearFinalScore}
                  isLoading={pending === "clearFinal"}
                  isDisabled={pending != null && pending !== "clearFinal"}
                >
                  Clear
                </Button>
                <Button
                  size="sm"
                  variant="flat"
                  onPress={pullScores}
                  isLoading={pending === "pull"}
                  isDisabled={pending != null && pending !== "pull"}
                >
                  Pull scores
                </Button>
              </div>
              {pullNotice && <p className="text-xs text-default-500 mt-2">{pullNotice}</p>}
            </div>
            )}
            </div>
          </section>

          <section>
            <h2 className="text-lg font-semibold mb-4 text-foreground">
              Boxes
            </h2>
            <div className="rounded-xl overflow-hidden bg-default-50 p-4 sm:p-6">
              <div className="flex items-center gap-3">
                <Switch
                  isSelected={boxesEnabled}
                  onValueChange={changeBoxesEnabled}
                  isDisabled={pending != null}
                >
                  Boxes for this year
                </Switch>
                {pending === "boxes" && <Spinner size="sm" />}
              </div>
              <p className="text-xs text-default-500 mt-2">
                Shows the Boxes toggle on the season page for this year.
              </p>
              {boxesEnabled && (
                <div>
                  {numbersDrawn && (
                    <div className="mt-6 pt-6 border-t border-default-200 flex flex-col items-start gap-2 w-full min-w-0">
                      <h3 className="text-sm font-medium text-default-600 mb-3">Quarter scores</h3>
                      {BOX_QUARTERS.map((quarter) => (
                        <div key={quarter.id} className="flex flex-wrap items-center gap-2">
                          <span className="w-10 text-xs text-default-500">{quarter.label}</span>
                          <Input
                            size="sm"
                            type="number"
                            min="0"
                            label={rowTeam || "Left"}
                            labelPlacement="inside"
                            value={quarterScores[quarter.id][0]}
                            onValueChange={(value) =>
                              setQuarterScores((current) => ({
                                ...current,
                                [quarter.id]: [value, current[quarter.id][1]],
                              }))
                            }
                            className="w-[110px]"
                          />
                          <Input
                            size="sm"
                            type="number"
                            min="0"
                            label={colTeam || "Top"}
                            labelPlacement="inside"
                            value={quarterScores[quarter.id][1]}
                            onValueChange={(value) =>
                              setQuarterScores((current) => ({
                                ...current,
                                [quarter.id]: [current[quarter.id][0], value],
                              }))
                            }
                            className="w-[110px]"
                          />
                        </div>
                      ))}
                      {scoreNotice && <p className="text-xs text-danger">{scoreNotice}</p>}
                      <div className="mt-4 flex gap-2">
                        <Button size="sm" variant="flat" onPress={saveQuarterScores} isLoading={pending === "scores"} isDisabled={pending != null && pending !== "scores"}>
                          Save
                        </Button>
                        <Button size="sm" variant="flat" onPress={clearQuarterScores} isLoading={pending === "clearScores"} isDisabled={pending != null && pending !== "clearScores"}>
                          Clear
                        </Button>
                        <Button size="sm" variant="flat" onPress={pullScores} isLoading={pending === "pull"} isDisabled={pending != null && pending !== "pull"}>
                          Pull scores
                        </Button>
                      </div>
                      {pullNotice && <p className="text-xs text-default-500">{pullNotice}</p>}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          </div>

          <PaymentsDrawer
            isOpen={isPaymentsOpen}
            onClose={() => setIsPaymentsOpen(false)}
            year={currentYear}
          />

          <section>
            <h2 className="text-lg font-semibold mb-4 text-foreground">
              Questions
            </h2>
            {!gameStarted && (
            <div className="rounded-xl overflow-hidden bg-default-50 p-4 sm:p-6 mb-4">
              <Form
                id="questionForm"
                className="grid gap-4 questionDrawerForm"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const data = Object.fromEntries(new FormData(e.currentTarget));
                  const saved = await onSubmitQuestion(
                    data.prompt,
                    data.choices || "",
                    followTeams,
                    leftAbbr,
                    topAbbr
                  );
                  if (saved) document.getElementById("questionForm").reset();
                }}
              >
                <div className="flex flex-col sm:flex-row w-full gap-4 items-stretch sm:items-end">
                  <Input
                    label="Prompt"
                    labelPlacement="inside"
                    name="prompt"
                    type="text"
                    className="flex-1 min-w-0"
                  />
                  <Input
                    label="Choices"
                    labelPlacement="inside"
                    name="choices"
                    type="text"
                    isDisabled={followTeams}
                    placeholder={followTeams ? teamChoicePreview || "Two teams" : undefined}
                    className="flex-1 min-w-0"
                  />
                  <Button
                    type="submit"
                    variant="solid"
                    color="secondary"
                    className="h-14 shrink-0 self-start sm:self-end"
                    isLoading={pending === "question"}
                    isDisabled={pending != null && pending !== "question"}
                  >
                    Add Question
                  </Button>
                </div>
                <Switch isSelected={followTeams} onValueChange={(selected) => {
                  setFollowTeams(selected);
                  setQuestionNotice("");
                }}>
                  Choices follow the two teams
                </Switch>
                {questionNotice && (
                  <p className="text-sm text-danger">{questionNotice}</p>
                )}
              </Form>
            </div>
            )}
            <div className="w-full overflow-x-auto rounded-xl overflow-hidden bg-default-100 dark:bg-default-100/20 admin-questions-table">
              <div className="min-w-[640px]">
              <Table aria-label="Questions table">
                <TableHeader>
                  <TableColumn key="reorder" width={44} aria-label={isMobile ? "Edit" : "Reorder"} />
                  <TableColumn key="no">NO.</TableColumn>
                  <TableColumn key="prompt">PROMPT</TableColumn>
                  <TableColumn key="choices">CHOICES</TableColumn>
                  <TableColumn key="correct">CORRECT</TableColumn>
                  <TableColumn key="actions" align="end" width={60} />
                </TableHeader>
                <TableBody items={questionList}>
                  {(item) => (
                    <TableRow
                      key={item.id}
                      draggable={!isMobile}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", item.id);
                        e.dataTransfer.effectAllowed = "move";
                        handleDragStart(item.id);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        handleDragOver(item.id);
                      }}
                      onDragLeave={handleDragLeave}
                      onDrop={(e) => {
                        e.preventDefault();
                        const draggedId = e.dataTransfer.getData("text/plain");
                        handleDrop(draggedId, item.id);
                      }}
                      onDragEnd={handleDragEnd}
                      className={
                        draggedId === item.id
                          ? "opacity-50 bg-default-100 dark:bg-default-100/20"
                          : dropTargetId === item.id
                            ? "bg-primary-100/30 dark:bg-primary-900/20"
                            : undefined
                      }
                    >
                      <TableCell className="w-10 whitespace-nowrap">
                        {isMobile ? (
                          <Button
                            isIconOnly
                            size="sm"
                            variant="light"
                            onPress={() => openDrawer(item)}
                            aria-label="Edit question"
                          >
                            <IoPencil fontSize="20px" />
                          </Button>
                        ) : (
                          <span
                            className="inline-flex cursor-grab active:cursor-grabbing text-default-500 hover:text-foreground select-none"
                            aria-label="Drag to reorder"
                          >
                            <IoReorderThree className="text-xl" />
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {item.order}
                      </TableCell>
                      <TableCell className="max-w-[280px]">
                        {item.prompt}
                      </TableCell>
                      <TableCell className="max-w-[320px]">
                        <div className="flex flex-wrap gap-1.5">
                          {(Array.isArray(item.choices)
                            ? item.choices
                            : item.choices
                              ? [item.choices]
                              : []
                          ).map((choice, i) => (
                            <Chip
                              key={i}
                              size="sm"
                              variant="flat"
                              className="text-xs"
                            >
                              {String(choice).trim()}
                            </Chip>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        {item.correctChoice == null ? (
                          <span className="text-default-400">—</span>
                        ) : (
                          <Chip size="sm" color="success" variant="flat">
                            {item.correctChoice}
                          </Chip>
                        )}
                      </TableCell>
                      <TableCell className="admin-questions-table-actions">
                        <Button
                          isIconOnly
                          size="sm"
                          variant="light"
                          onPress={() => openDrawer(item)}
                          aria-label="Edit question"
                        >
                          <IoPencil fontSize="20px" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              </div>
            </div>
          </section>

          {currentYear === "2027" && (
            <section>
              <h2 className="text-lg font-semibold mb-4 text-foreground">
                Testing
              </h2>
              <div className="rounded-xl overflow-hidden bg-default-50 p-4 sm:p-6">
                <h3 className="text-sm font-medium text-default-600 mb-2">
                  Correct choice (2027 only)
                </h3>
                <p className="text-xs text-default-500 mb-3">
                  Only affects 2027 data. Use to quickly test scoring states.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="flat"
                    color="primary"
                    onPress={populate2027CorrectChoices}
                    isLoading={pending === "populate"}
                    isDisabled={pending != null && pending !== "populate"}
                  >
                    Populate correct (first choice per question)
                  </Button>
                  <Button
                    size="sm"
                    variant="flat"
                    color="default"
                    onPress={clear2027CorrectChoices}
                    isLoading={pending === "clearCorrect"}
                    isDisabled={pending != null && pending !== "clearCorrect"}
                  >
                    Reset correct (clear all)
                  </Button>
                </div>
              </div>
            </section>
          )}

          <QuestionDrawer
            isOpen={isDrawerOpen}
            questionObject={selectedQuestion}
            year={currentYear}
            isClosed={closeDrawer}
          />
        </div>
      ) : (
        <div className="max-w-5xl w-full text-center">
          <h1>You don't have permissions to view this page.</h1>
          <h2>
            Return to{" "}
            <NavLink to="/dashboard" className="text-decoration: underline">
              Dashboard
            </NavLink>{" "}
          </h2>
        </div>
      )}
    </div>
  );
}

export default Admin;
