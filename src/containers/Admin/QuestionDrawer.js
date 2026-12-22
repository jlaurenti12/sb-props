import React, { useEffect, useMemo, useState } from "react";
import { useMediaQuery } from "react-responsive";
import "../../assets/styles/Leaderboard.css";
import { db } from "../../services/firebase";
import { updateDoc, doc, deleteDoc } from "firebase/firestore";
import {
  Form,
  Input,
  Button,
  Switch,
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerBody,
  DrawerFooter,
} from "@heroui/react";
import { drawerMotion } from "../../data/drawerMotion";

function QuestionDrawer({ isOpen, isClosed, year, questionObject }) {
  const isMobile = useMediaQuery({ maxWidth: 768 });
  const [prompt, setPrompt] = useState("");
  const [choicesText, setChoicesText] = useState("");
  const [correctChoice, setCorrectChoice] = useState("");
  const [teamChoices, setTeamChoices] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const questionDoc = questionObject
    ? doc(db, "games", year, "propQuestions", questionObject.id)
    : null;

  useEffect(() => {
    if (questionObject) {
      setPrompt(questionObject.prompt ?? "");
      setChoicesText(
        Array.isArray(questionObject.choices)
          ? questionObject.choices.join(", ")
          : questionObject.choices ?? ""
      );
      setCorrectChoice(questionObject.correctChoice ?? "");
      setTeamChoices(questionObject.teamChoices === true);
    }
  }, [questionObject, isOpen]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!questionDoc || saving || deleting) return;
    setSaving(true);
    try {
      await updateDoc(questionDoc, {
        prompt: prompt.trim(),
        choices: choicesText.split(",").map((c) => c.trim()).filter(Boolean),
        correctChoice: correctChoice.trim() || null,
        teamChoices,
      });
      isClosed();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (saving || deleting) return;
    isClosed();
  };

  const handleDelete = async () => {
    if (!questionDoc || saving || deleting || !window.confirm("Delete this question? This cannot be undone.")) return;
    setDeleting(true);
    try {
      await deleteDoc(questionDoc);
      isClosed();
    } catch (err) {
      console.error(err);
    } finally {
      setDeleting(false);
    }
  };

  const placement = isMobile ? "bottom" : "right";
  const motionProps = useMemo(() => drawerMotion(placement), [placement]);

  return (
    <Drawer
      isOpen={isOpen}
      size={isMobile ? "2xl" : "md"}
      placement={placement}
      onClose={isClosed}
      backdrop="blur"
      motionProps={motionProps}
      classNames={isMobile ? { base: "!max-h-[85vh] rounded-t-2xl" } : undefined}
    >
      <DrawerContent>
        {(onClose) => (
          <>
            <DrawerHeader className="flex flex-col gap-1">
              Edit question
            </DrawerHeader>

            <DrawerBody className="overflow-y-auto">
              <Form
                id="edit-question-form"
                className="flex flex-col gap-4"
                onSubmit={handleSave}
              >
                <Input
                  label="Prompt"
                  labelPlacement="outside"
                  placeholder="Question prompt"
                  value={prompt}
                  onValueChange={setPrompt}
                  variant="bordered"
                  description="The question text shown to users."
                />
                <Input
                  label="Choices"
                  labelPlacement="outside"
                  placeholder="Choice 1, Choice 2, Choice 3"
                  value={choicesText}
                  onValueChange={setChoicesText}
                  variant="bordered"
                  description={
                    teamChoices
                      ? "The first two choices are the boxes teams and update when you save those teams."
                      : "Separate choices with commas."
                  }
                />
                <Switch
                  isSelected={teamChoices}
                  onValueChange={setTeamChoices}
                  isDisabled={saving || deleting}
                >
                  Choices follow the two teams
                </Switch>
                <Input
                  label="Correct choice"
                  labelPlacement="outside"
                  placeholder="Exact text of the correct choice"
                  value={correctChoice}
                  onValueChange={setCorrectChoice}
                  variant="bordered"
                  description="Must match one of the choices exactly, or leave blank."
                />
              </Form>

              <div className="mt-6 pt-4 border-t border-default-200">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={saving || deleting}
                  className="text-sm text-danger hover:underline focus:outline-none focus:underline disabled:opacity-50"
                >
                  {deleting ? "Deleting…" : "Delete question"}
                </button>
              </div>
            </DrawerBody>

            <DrawerFooter className="flex gap-2 justify-end">
              <Button variant="flat" onPress={handleCancel} isDisabled={saving || deleting}>
                Cancel
              </Button>
              <Button
                color="primary"
                type="submit"
                form="edit-question-form"
                isLoading={saving}
                isDisabled={deleting}
              >
                Save
              </Button>
            </DrawerFooter>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}

export default QuestionDrawer;
