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

function CircleIcon({ size = 14, className, children }) {
  return (
    <svg
      className={className}
      fill="none"
      height={size}
      viewBox="0 0 24 24"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function CheckIcon({ size = 14, className }) {
  return (
    <CircleIcon size={size} className={className}>
      <path
        d="M12 2C6.49 2 2 6.49 2 12C2 17.51 6.49 22 12 22C17.51 22 22 17.51 22 12C22 6.49 17.51 2 12 2ZM16.78 9.7L11.11 15.37C10.97 15.51 10.78 15.59 10.58 15.59C10.38 15.59 10.19 15.51 10.05 15.37L7.22 12.54C6.93 12.25 6.93 11.77 7.22 11.48C7.51 11.19 7.99 11.19 8.28 11.48L10.58 13.78L15.72 8.64C16.01 8.35 16.49 8.35 16.78 8.64C17.07 8.93 17.07 9.4 16.78 9.7Z"
        fill="currentColor"
      />
    </CircleIcon>
  );
}

function CloseIcon({ size = 14, className }) {
  return (
    <CircleIcon size={size} className={className}>
      <path
        d="M12 2C6.49 2 2 6.49 2 12C2 17.51 6.49 22 12 22C17.51 22 22 17.51 22 12C22 6.49 17.51 2 12 2ZM15.36 14.3C15.65 14.59 15.65 15.07 15.36 15.36C15.21 15.51 15.02 15.58 14.83 15.58C14.64 15.58 14.45 15.51 14.3 15.36L12 13.06L9.7 15.36C9.55 15.51 9.36 15.58 9.17 15.58C8.98 15.58 8.79 15.51 8.64 15.36C8.35 15.07 8.35 14.59 8.64 14.3L10.94 12L8.64 9.7C8.35 9.41 8.35 8.93 8.64 8.64C8.93 8.35 9.41 8.35 9.7 8.64L12 10.94L14.3 8.64C14.59 8.35 15.07 8.35 15.36 8.64C15.65 8.93 15.65 9.41 15.36 9.7L13.06 12L15.36 14.3Z"
        fill="currentColor"
      />
    </CircleIcon>
  );
}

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
      endContent={
        status === "Correct" ? (
          <CheckIcon className="ml-1 shrink-0" />
        ) : status === "Incorrect" ? (
          <CloseIcon className="ml-1 shrink-0" />
        ) : undefined
      }
      title={entry || undefined}
      classNames={{
        base: "max-w-full min-w-0",
        content: "min-w-0 truncate text-left",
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
                    <TableColumn width="27%">ANSWER</TableColumn>
                    <TableColumn width="27%">GUESS</TableColumn>
                  </TableHeader>

                  <TableBody>
                    {entries.map((responses, index) => (
                      <TableRow key={index}>
                        <TableCell width="46%">{responses[0]}</TableCell>
                        <TableCell width="27%">{responses[2]}</TableCell>
                        <TableCell width="27%" className="max-w-0">{entryChip(responses[3], responses[1])}</TableCell>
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
