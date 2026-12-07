import React, { useEffect, useState } from "react";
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
import { IoCheckmark, IoClose } from "react-icons/io5";
import { NFL_TEAMS, TeamSwatch, canonicalTeamName, findTeam, teamAbbreviation, teamChoiceUpdate } from "../../data/nflTeams";
import { BOX_QUARTERS } from "../../data/boxQuarters";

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
    try {
      await addDoc(questionsCollectionRef, question);
      setQuestionNotice("");
      setFollowTeams(false);
      getQuestionList();
      return true;
    } catch (err) {
      console.error(err);
      return false;
    }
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
  const [boxesEnabled, setBoxesEnabled] = useState(false);
  const [boxesStatus, setBoxesStatus] = useState("setup");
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
  const [finalScore, setFinalScore] = useState(null);
  const [isEditingFinalScore, setIsEditingFinalScore] = useState(false);
  const [editFinalScoreValue, setEditFinalScoreValue] = useState("");
  const statusDoc = doc(db, "games", currentYear);

  const getGameStatus = async () => {
    const docSnap = await getDoc(statusDoc);
    const data = docSnap.data();
    setGameStarted(data.gameStatus);
    setGameOver(data.gameOver);
    setBoxesEnabled(data.boxesEnabled === true);
    setBoxesStatus(
      data.boxesStatus === "open" || data.boxesStatus === "locked"
        ? data.boxesStatus
        : "setup"
    );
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
  };

  const changeBoxesEnabled = async (enabled) => {
    await updateDoc(statusDoc, { boxesEnabled: enabled });
    setBoxesEnabled(enabled);
  };

  const changeBoxesStatus = async (status) => {
    await updateDoc(statusDoc, { boxesStatus: status });
    setBoxesStatus(status);
  };

  const drawBoxNumbers = async () => {
    if (
      numbersDrawn &&
      !window.confirm("Redraw the numbers? This replaces the digits on the board.")
    ) {
      return;
    }
    const shuffle = () => {
      const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
      for (let i = digits.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [digits[i], digits[j]] = [digits[j], digits[i]];
      }
      return digits;
    };
    await updateDoc(statusDoc, {
      boxRowNumbers: shuffle(),
      boxColNumbers: shuffle(),
    });
    setNumbersDrawn(true);
  };

  const clearBoxNumbers = async () => {
    if (!window.confirm("Clear the numbers? The board goes back to blank axes.")) return;
    await updateDoc(statusDoc, {
      boxRowNumbers: deleteField(),
      boxColNumbers: deleteField(),
    });
    setNumbersDrawn(false);
  };

  const saveBoxTeams = async () => {
    const left = rowTeam.trim();
    const top = colTeam.trim();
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
    await updateDoc(statusDoc, {
      boxQuarterScores: Object.keys(next).length > 0 ? next : deleteField(),
    });
  };

  const clearQuarterScores = async () => {
    if (!window.confirm("Clear the quarter scores? Winners go back to upcoming.")) return;
    setScoreNotice("");
    setQuarterScores({ q1: ["", ""], half: ["", ""], q3: ["", ""], final: ["", ""] });
    await updateDoc(statusDoc, { boxQuarterScores: deleteField() });
  };

  const changeStatus = async () => {
    gameStarted === true
      ? await updateDoc(statusDoc, { gameStatus: false })
      : await updateDoc(statusDoc, { gameStatus: true });
    getGameStatus();
  };

  const changeEnd = async () => {
    gameOver === true
      ? await updateDoc(statusDoc, { gameOver: false })
      : await updateDoc(statusDoc, { gameOver: true });
    getGameStatus();
  };

  const saveFinalScore = async (value) => {
    await updateDoc(statusDoc, { finalScore: value });
    setFinalScore(value);
    setIsEditingFinalScore(false);
    setEditFinalScoreValue("");
    getGameStatus();
  };

  const startEditFinalScore = () => {
    setEditFinalScoreValue(finalScore ?? "");
    setIsEditingFinalScore(true);
  };

  const cancelEditFinalScore = () => {
    setIsEditingFinalScore(false);
    setEditFinalScoreValue("");
  };

  const populate2027CorrectChoices = async () => {
    if (
      !window.confirm(
        "Set correctChoice to the first choice for every 2027 question only. 2026 data will not be touched. Continue?"
      )
    )
      return;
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
  };

  const clear2027CorrectChoices = async () => {
    if (
      !window.confirm(
        "Set correctChoice to null for every 2027 question only. 2026 data will not be touched. Continue?"
      )
    )
      return;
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
  };

  // for checking admin status
  const [user, loading] = useAuthState(auth);
  const [isAdmin, setIsAdmin] = useState("false");

  const fetchUserStatus = async () => {
    try {
      const q = query(collection(db, "users"), where("uid", "==", user.uid));
      const doc = await getDocs(q);
      const snapshot = doc.docs[0];
      const data = snapshot.data();
      setIsAdmin(data.isAdmin);
    } catch (err) {
      console.error(err);
      alert("An error occured while fetching user data");
    }
  };

  useEffect(() => {
    if (loading) return;
    if (!user) return navigate("/");

    fetchUserStatus();
    getQuestionList();
    getGameStatus();
    setSelectedQuestion(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, currentYear]);

  const leftAbbr = teamAbbreviation(rowTeam);
  const topAbbr = teamAbbreviation(colTeam);
  const teamChoicePreview =
    leftAbbr && topAbbr && leftAbbr !== topAbbr ? `${leftAbbr}, ${topAbbr}` : "";

  return (
    <div className="flex flex-col items-center px-4 sm:px-6 w-full min-w-0 pb-8">
      {isAdmin ? (
        <div className="space-y-6 sm:space-y-8 max-w-5xl w-full">
          {/* Game controls section */}
          <section>
            <h2 className="text-lg font-semibold mb-4 text-foreground">
              Game controls
            </h2>
            <div className="rounded-xl overflow-hidden bg-default-50 p-4 sm:p-6">
            <div className="flex flex-wrap gap-3 sm:gap-4 items-center">
              {gameStarted ? (
                <Button onPress={() => changeStatus()}>Unstart Game</Button>
              ) : (
                <Button onPress={() => changeStatus()} color="primary">
                  Start Game
                </Button>
              )}

              {gameOver ? (
                <Button onPress={() => changeEnd()}>Unfinish Game</Button>
              ) : (
                <Button onPress={() => changeEnd()} color="warning">
                  End Game
                </Button>
              )}
              <Button variant="flat" onPress={() => setIsPaymentsOpen(true)}>
                Payments
              </Button>
            </div>

            <div className="mt-6 pt-6 border-t border-default-200">
              <Switch
                isSelected={boxesEnabled}
                onValueChange={changeBoxesEnabled}
              >
                Boxes for this year
              </Switch>
              <p className="text-xs text-default-500 mt-2">
                Shows the Props / Boxes toggle on the season page for this year.
              </p>
              {boxesEnabled && (
                <div className="mt-4 flex flex-col items-start gap-2">
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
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
                    <Button size="sm" variant="flat" onPress={saveBoxTeams}>
                      Save teams
                    </Button>
                  </div>
                  <p className="text-xs text-default-500">
                    Left is that team’s score. Top is the other team’s score. Saving also fills prop questions whose choices are the two teams: left team first, top team second.
                  </p>
                  {teamNotice && <p className="text-xs text-default-500">{teamNotice}</p>}
                  <div className="flex flex-wrap gap-2">
                    {boxesStatus !== "open" ? (
                      <Button
                        size="sm"
                        color="secondary"
                        onPress={() => changeBoxesStatus("open")}
                      >
                        Open claims
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        color="warning"
                        onPress={() => changeBoxesStatus("locked")}
                      >
                        Lock claims
                      </Button>
                    )}
                    {boxesStatus === "locked" && (
                      <Button
                        size="sm"
                        variant="flat"
                        onPress={() => changeBoxesStatus("open")}
                      >
                        Reopen claims
                      </Button>
                    )}
                    {boxesStatus === "locked" && (
                      <Button size="sm" color="secondary" onPress={drawBoxNumbers}>
                        {numbersDrawn ? "Redraw numbers" : "Draw numbers"}
                      </Button>
                    )}
                    {numbersDrawn && (
                      <Button size="sm" variant="flat" onPress={clearBoxNumbers}>
                        Clear numbers
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-default-500">
                    {boxesStatus === "open"
                      ? "People can pick squares and submit an entry. Numbers stay hidden."
                      : boxesStatus === "locked"
                        ? numbersDrawn
                          ? "Numbers are on the board."
                          : "Claims are closed. Draw numbers when you are ready."
                        : "Claims stay closed until you open them."}
                  </p>
                  {numbersDrawn && (
                    <div className="mt-4 flex flex-col gap-2">
                      <p className="text-sm font-medium text-foreground">Quarter scores</p>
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
                      <div className="flex gap-2">
                        <Button size="sm" variant="flat" onPress={saveQuarterScores}>
                          Save scores
                        </Button>
                        <Button size="sm" variant="flat" onPress={clearQuarterScores}>
                          Clear scores
                        </Button>
                      </div>
                      {scoreNotice && <p className="text-xs text-danger">{scoreNotice}</p>}
                      <p className="text-xs text-default-500">
                        The last digit of each score picks the square. Clear both fields to remove a quarter.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {currentYear === "2027" && (
              <div className="mt-6 pt-6 border-t border-default-200">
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
                  >
                    Populate correct (first choice per question)
                  </Button>
                  <Button
                    size="sm"
                    variant="flat"
                    color="default"
                    onPress={clear2027CorrectChoices}
                  >
                    Reset correct (clear all)
                  </Button>
                </div>
              </div>
            )}

            <div className="mt-6 pt-6 border-t border-default-200 flex flex-col items-start w-full min-w-0">
              <h3 className="text-sm font-medium text-default-600 mb-3">
                Final score (tiebreaker)
              </h3>
              {finalScore != null && finalScore !== "" && !isEditingFinalScore ? (
                <div className="flex flex-row flex-wrap items-center gap-3 justify-start">
                  <span className="text-2xl font-semibold text-foreground">
                    {finalScore}
                  </span>
                  <Button
                    size="sm"
                    variant="flat"
                    onPress={startEditFinalScore}
                  >
                    Edit
                  </Button>
                </div>
              ) : isEditingFinalScore ? (
                <div className="flex flex-row flex-wrap items-center gap-2 justify-start">
                  <Input
                    type="number"
                    placeholder="Final score"
                    value={editFinalScoreValue}
                    onValueChange={setEditFinalScoreValue}
                    className="max-w-[120px] w-[120px]"
                    autoFocus
                  />
                  <Button
                    size="sm"
                    color="primary"
                    onPress={() => saveFinalScore(editFinalScoreValue)}
                    isIconOnly
                    aria-label="Save"
                  >
                    <IoCheckmark />
                  </Button>
                  <Button
                    size="sm"
                    variant="flat"
                    onPress={cancelEditFinalScore}
                    isIconOnly
                    aria-label="Cancel"
                  >
                    <IoClose />
                  </Button>
                </div>
              ) : (
                <Form
                  id="finalScoreForm"
                  className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 justify-start w-full max-w-full sm:max-w-max"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = Object.fromEntries(
                      new FormData(e.currentTarget)
                    );
                    if (data.final != null && data.final !== "") {
                      saveFinalScore(data.final);
                      document.getElementById("finalScoreForm").reset();
                    }
                  }}
                >
                  <Input
                    label="Final score"
                    labelPlacement="inside"
                    name="final"
                    type="number"
                    placeholder="Final score"
                    className="w-full sm:max-w-[120px] sm:w-[120px] shrink-0"
                  />
                  <Button type="submit" className="h-14">
                    Add final score
                  </Button>
                  {/* <Button
                fullWidth
                type="submit"
                variant="solid"
                color="secondary"
                className="h-14"
              > */}
                </Form>
              )}
            </div>
            </div>
          </section>

          <PaymentsDrawer
            isOpen={isPaymentsOpen}
            onClose={() => setIsPaymentsOpen(false)}
            year={currentYear}
          />

          <section>
            <h2 className="text-lg font-semibold mb-4 text-foreground">
              Add question
            </h2>
            <div className="rounded-xl overflow-hidden bg-default-50 p-4 sm:p-6">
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
                className="shrink-0 self-start sm:self-end"
              >
                Submit Question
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
          </section>

          <section className="mt-6 sm:mt-8">
            <h2 className="text-lg font-semibold mb-4 text-foreground">
              Questions
            </h2>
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
