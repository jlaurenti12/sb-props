import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAuthState } from "react-firebase-hooks/auth";
import { useNavigate } from "react-router-dom";
import { auth, db } from "../../services/firebase";
import { IoArrowForwardCircleSharp } from "react-icons/io5";
import { doc, onSnapshot } from "firebase/firestore";
import Leaderboard from "./Leaderboard";
import NewDrawer from "./NewDrawer.js";
import AnswerBreakdownDrawer from "./AnswerBreakdownDrawer.js";
import {
  Table,
  TableHeader,
  TableBody,
  TableColumn,
  TableRow,
  TableCell,
  Tooltip,
  Button,
  Skeleton,
  Alert,
  Tabs,
  Tab,
} from "@heroui/react";
import BoxesPanel from "./BoxesPanel.js";

const seasonTabKey = (year) => `sb-season-tab-${year}`;

const readSeasonTab = (year) => {
  try {
    return window.localStorage.getItem(seasonTabKey(year)) === "boxes"
      ? "boxes"
      : "props";
  } catch {
    return "props";
  }
};

function Dashboard({year}) {
  const [user, loading] = useAuthState(auth);
  const [questionList, setQuestionList] = useState([]);
  const navigate = useNavigate();
  const [quizList, setQuizList] = useState([]);
  const [name, setName] = useState("");
  const [remainingQuestions, setRemainingQuestions] = useState();
  const [selectedMax, setSelectedMax] = useState(null);
  const [selectedResponses, setSelectedResponses] = useState([]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [gameStarted, setGameStarted] = useState();
  const [gameOver, setGameOver] = useState();
  const [finalScore, setFinalScore] = useState();
  const [propsEnabled, setPropsEnabled] = useState(true);
  const [boxesEnabled, setBoxesEnabled] = useState(false);
  const [statusYear, setStatusYear] = useState(null);
  const [seasonTab, setSeasonTab] = useState("props");
  const [isLoaded, setIsLoaded] = useState(false);
  const [, setLeaderboardStats] = useState({ entryCount: 0, winner: null });
  const [selectedUser, setSelectedUser] = useState(null);
  const [isBreakdownOpen, setIsBreakdownOpen] = useState(false);
  const [toast, setToast] = useState({ show: false, color: "success", title: "", description: "" });
  const prevAnswersRef = useRef([]);

  const selectSeasonTab = (key) => {
    const next = key === "boxes" ? "boxes" : "props";
    setSeasonTab(next);
    try {
      window.localStorage.setItem(seasonTabKey(year), next);
    } catch {
      // Tab still updates for this visit if storage is unavailable.
    }
  };

  const onPropsData = useCallback((payload) => {
    setQuestionList(payload.questions);
    setQuizList(payload.myQuizzes);
    setName(payload.name);
    setRemainingQuestions(payload.remaining);
    setIsLoaded(true);

    const answers = payload.answers;
    const isRevealed = (choice) =>
      choice != null && choice !== "" && choice !== "N/A" && choice !== "Push";

    if (payload.myQuizzes.length > 0 && prevAnswersRef.current.length > 0) {
      const userQuiz = payload.myQuizzes[0];
      for (let i = 0; i < answers.length; i++) {
        const wasRevealed = isRevealed(prevAnswersRef.current[i]);
        const isNowRevealed = isRevealed(answers[i]);
        if (!wasRevealed && isNowRevealed) {
          const question = payload.questions[i];
          const userAnswer = userQuiz.responses[i];
          const isCorrect = userAnswer === answers[i];
          setToast({
            show: true,
            color: isCorrect ? "success" : "danger",
            title: isCorrect ? "Correct" : "Incorrect",
            description: `Your answer "${userAnswer}" to "${question.prompt}" was ${isCorrect ? "correct!" : "incorrect :("}`,
          });
          break;
        }
      }
    }

    prevAnswersRef.current = [...answers];
  }, []);

  const onStartQuiz = async () => {
    return navigate("/quiz", { state: { id: user?.uid, year: year } });
  };

  const openDrawer = (quiz, remaining) => {
    setSelectedMax(quiz.score + remaining);
    setSelectedUser(quiz);
    let arr = [];
    let arr2 = [];

    for (let index = 0; index < questionList.length; index++) {
      if (questionList[index].correctChoice == null) {
        arr.push(questionList[index].prompt, quiz.responses[index], "--", "--");
      } else if (
        questionList[index].correctChoice === "N/A" ||
        questionList[index].correctChoice === "Push"
      ) {
        arr.push(
          questionList[index].prompt,
          quiz.responses[index],
          questionList[index].correctChoice,
          "--"
        );
      } else if (questionList[index].correctChoice === quiz.responses[index]) {
        arr.push(
          questionList[index].prompt,
          quiz.responses[index],
          questionList[index].correctChoice,
          "Correct"
        );
      } else {
        arr.push(
          questionList[index].prompt,
          quiz.responses[index],
          questionList[index].correctChoice,
          "Incorrect"
        );
      }

      arr2.push(arr);
      arr = [];
    }

    setSelectedResponses(arr2);
    setIsDrawerOpen(true);
  };

  const closeDrawer = () => {
    setIsDrawerOpen(false);
  };

  // const handleSelectionChange = (e) => {
  //   setCurrentYear(e.target.value);
  // } 

  useEffect(() => {
    prevAnswersRef.current = [];
    setStatusYear(null);
    setIsLoaded(false);
    setQuizList([]);
    setQuestionList([]);
    setSeasonTab(year ? readSeasonTab(year) : "props");
  }, [year]);

  useEffect(() => {
    if (loading) return;
    if (!user) navigate("/");
  }, [loading, navigate, user]);

  useEffect(() => {
    if (!user || !year) return undefined;
    const unsubscribe = onSnapshot(doc(db, "games", year), (snapshot) => {
      const data = snapshot.data() || {};
      setGameStarted(data.gameStatus);
      setGameOver(data.gameOver);
      setFinalScore(data.finalScore);
      setPropsEnabled(data.propsEnabled !== false);
      setBoxesEnabled(data.boxesEnabled === true);
      setStatusYear(year);
    });
    return unsubscribe;
  }, [user, year]);

  useEffect(() => {
    if (!toast.show) return;
    const t = setTimeout(() => setToast((prev) => ({ ...prev, show: false })), 6500);
    return () => clearTimeout(t);
  }, [toast.show]);

  const statusReady = statusYear === year;
  const showProps = statusReady && propsEnabled;
  const showBoxes = statusReady && boxesEnabled;
  const activeTab = showBoxes && (!showProps || seasonTab === "boxes") ? "boxes" : "props";

  return (

    <div className="table">
      {toast.show && (
        <div className="fixed top-4 left-4 right-4 z-[9999] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:max-w-lg animate-in fade-in slide-in-from-top-4 duration-300">
          <Alert
            color={toast.color}
            variant="solid"
            title={toast.title}
            description={toast.description}
            isClosable
            onClose={() => setToast((prev) => ({ ...prev, show: false }))}
            classNames={{ base: "shadow-lg" }}
          />
        </div>
      )}
      {/* <Select 
        label="Select a year"
        selectedKeys={[currentYear]}
        onChange={handleSelectionChange}
        >
          {years.map((year) => (
            <SelectItem key={year.key}>{year.label}</SelectItem>
          ))}
      </Select> */}
      {showProps && showBoxes && (
        <div className="pb-4">
          <Tabs
            aria-label="Season game"
            fullWidth
            selectedKey={activeTab}
            onSelectionChange={(key) => selectSeasonTab(String(key))}
            classNames={{ panel: "hidden" }}
          >
            <Tab key="props" title="Props" />
            <Tab key="boxes" title="Boxes" />
          </Tabs>
        </div>
      )}
      {activeTab === "boxes" && showBoxes ? (
        <BoxesPanel year={year} />
      ) : showProps ? (
      <div className="tableContent flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-foreground">Your entries</h2>
        <Skeleton className="rounded-lg" isLoaded={isLoaded}>
          <Table color="secondary" aria-label="Your entries table">
            <TableHeader>
              <TableColumn>NAME</TableColumn>
              <TableColumn className="text-center">SCORE</TableColumn>
              <TableColumn className="text-center">MAX</TableColumn>
              <TableColumn></TableColumn>
            </TableHeader>

            {quizList.length === 0 ? (
              <TableBody emptyContent={"You haven't submitted an entry yet."}>
                {[]}
              </TableBody>
            ) : (
              <TableBody>
                {quizList.map((quiz, index) =>
                    <TableRow key={index}>
                      <TableCell>{name}</TableCell>
                      <TableCell className="text-center">{quiz.score}</TableCell>
                      <TableCell className="text-center">{remainingQuestions + quiz.score}</TableCell>
                      <TableCell>
                        <Tooltip
                          delay={0}
                          closeDelay={0}
                          content="See your responses"
                          className="dark"
                        >
                          <Button
                            isIconOnly
                            size="sm"
                            variant="light"
                            onPress={() =>
                              openDrawer(
                                quiz,
                                remainingQuestions
                              )
                            }
                            aria-label="See your responses"
                          >
                            <IoArrowForwardCircleSharp fontSize="24px" />
                          </Button>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                )}
              </TableBody>
            )}
          </Table>
        </Skeleton>
        {!gameStarted && (
          <Skeleton className="rounded-lg" isLoaded={isLoaded}>
            <Button
              fullWidth
              color="secondary"
              onPress={onStartQuiz}
            >
              Add Entry
            </Button>
          </Skeleton>
        )}

        <AnswerBreakdownDrawer
          isOpen={isBreakdownOpen}
          onClose={() => setIsBreakdownOpen(false)}
          year={year}
        />
        <NewDrawer
          isOpen={isDrawerOpen}
          name={name}
          quizData={selectedUser}
          userEntries={selectedResponses}
          maxScore={selectedMax}
          isClosed={closeDrawer}
        />

        <Leaderboard
          status={gameStarted}
          end={gameOver}
          finalScore={finalScore}
          year={year}
          onStatsReady={setLeaderboardStats}
          onAnswerBreakdownClick={() => setIsBreakdownOpen(true)}
          onPropsData={onPropsData}
        />
      </div>
      ) : null}
    </div>

  );
}

export default Dashboard;
