import React from "react";
import "../../assets/styles/Leaderboard.css";
import {
  Table,
  TableHeader,
  TableBody,
  TableColumn,
  TableRow,
  TableCell,
  Chip,
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerBody,
} from "@heroui/react";
import { rightDrawerMotion } from "../../data/drawerMotion";

function NewDrawer({
  isOpen,
  isClosed,
  quizData,
  maxScore,
  name,
  userEntries
}) {
  const statusColorMap = {
    Correct: "success",
    Incorrect: "danger",
  };

  const entryChip = (status, entry) => (
    <Chip
      color={statusColorMap[status] || "default"}
      size="md"
      variant="flat"
      classNames={{
        base: "h-auto max-w-full",
        content: "whitespace-normal text-left",
      }}
    >
      {entry || "—"}
    </Chip>
  );

  const quiz = quizData || {};
  const entries = userEntries || [];

  return (
    <Drawer
      isOpen={isOpen}
      size="xl"
      onClose={isClosed}
      backdrop="blur"
      motionProps={rightDrawerMotion}
      aria-label="Quiz responses drawer"
    >
      <DrawerContent>
        {(onClose) => (
          <>
            <DrawerHeader className="flex flex-col gap-1">
              {quiz.user === undefined ? name : quiz.user}
            </DrawerHeader>
            <DrawerBody className="px-4">
              <div className="grid grid-cols-3 gap-3 mb-6">
                <div className="rounded-lg bg-default-100 p-4 text-center">
                  <div className="text-small text-default-500 mb-1">Correct</div>
                  <div className="text-xl font-semibold">{quiz.score}</div>
                </div>
                <div className="rounded-lg bg-default-100 p-4 text-center">
                  <div className="text-small text-default-500 mb-1">Max</div>
                  <div className="text-xl font-semibold">{maxScore}</div>
                </div>
                <div className="rounded-lg bg-default-100 p-4 text-center">
                  <div className="text-small text-default-500 mb-1">Tiebreaker</div>
                  <div className="text-xl font-semibold">{quiz.tiebreaker}</div>
                </div>
              </div>

              <div className="min-w-0 w-full [&_table]:table-fixed [&_table]:w-full [&_th]:break-words [&_td]:break-words new-drawer-table-wrapper">
                <Table removeWrapper aria-label="Quiz responses table">
                  <TableHeader>
                    <TableColumn width="46%">QUESTION</TableColumn>
                    <TableColumn width="27%">CORRECT</TableColumn>
                    <TableColumn width="27%">YOUR ENTRY</TableColumn>
                  </TableHeader>

                  <TableBody>
                    {entries.map((responses, index) => (
                      <TableRow key={index}>
                        <TableCell width="46%">{responses[0]}</TableCell>
                        <TableCell width="27%">{responses[2]}</TableCell>
                        <TableCell width="27%">{entryChip(responses[3], responses[1])}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </DrawerBody>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}

export default NewDrawer;
