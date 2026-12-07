import React, { useEffect, useState } from "react";
import { useAuthState } from "react-firebase-hooks/auth";
import { useNavigate, NavLink, useLocation } from "react-router-dom";
import { auth, logout, db } from "../../services/firebase.js";
import { doc, collection, onSnapshot } from "firebase/firestore";
import { FiChevronDown } from "react-icons/fi";
import {
  Button,
  Navbar,
  NavbarBrand,
  NavbarContent,
  Image,
  DropdownItem,
  DropdownTrigger,
  Dropdown,
  DropdownMenu,
  Avatar,
  Skeleton,
} from "@heroui/react";
import mainLogo from "../../assets/images/sb_logo_lxi.svg";

const Navigation = ({getCurrentYear}) => {
  const [user, loading] = useAuthState(auth);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [initials, setInitials] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const [isLoaded, setIsLoaded] = useState(false);
  const [years, setYears] = useState([]);
  const [isYearDropdownOpen, setIsYearDropdownOpen] = useState(false);
  const [currentYear, setCurrentYear] = useState();
  const isQuizPage = location.pathname.startsWith("/quiz");

  const initialsFor = (fullName) => {
    const safe = String(fullName || "").trim();
    if (!safe) return "";
    const parts = safe.match(/(\b\S)?/g);
    if (!parts) return "";
    const edges = parts.join("").match(/(^\S|\S$)?/g);
    return edges ? edges.join("").toUpperCase() : "";
  };

  const handleSelectionChange = (year) => {
    getCurrentYear(year);
    setCurrentYear(year);
  };

  useEffect(() => {
    if (loading) return;
    if (!user) {
      const publicPaths = ["/", "/register", "/reset", "/set-new-password"];
      if (!publicPaths.includes(location.pathname)) {
        navigate("/");
      }
    }
  }, [loading, location.pathname, navigate, user]);

  useEffect(() => {
    if (loading || !user) return;
    setCurrentYear((current) => current || getCurrentYear());
    // Only set the default year once. Later route changes must not reset it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user]);

  useEffect(() => {
    if (!user) return undefined;
    const unsubscribe = onSnapshot(doc(db, "users", user.uid), (snapshot) => {
      const data = snapshot.data();
      if (!data) return;
      setIsAdmin(data.isAdmin === true);
      setEmail(data.email || "");
      setName(data.name || "");
      setInitials(initialsFor(data.name));
      setIsLoaded(true);
    });
    return unsubscribe;
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    const unsubscribe = onSnapshot(collection(db, "games"), (snapshot) => {
      const nextYears = snapshot.docs
        .map((gameDoc) => ({ key: gameDoc.id, label: gameDoc.id }))
        .sort((a, b) => b.key.localeCompare(a.key));
      setYears(nextYears);
    });
    return unsubscribe;
  }, [user]);

  return (
    <>
      {user ? (
        <div>
          <Navbar className="w-full">
            <NavbarBrand>
              <NavLink to="/dashboard">
                <Skeleton className="rounded-lg" isLoaded={isLoaded}>
                  <Image
                    height="40"
                    className="h-10 w-auto"
                    alt="Super Bowl LXI"
                    src={mainLogo}
                    radius="none"
                  />
                </Skeleton>
              </NavLink>
            </NavbarBrand>

            <NavbarContent as="div" justify="end">
              {isQuizPage ? (
                <Button
                  disableRipple
                  className="p-0 bg-transparent data-[hover=true]:bg-transparent"
                  radius="sm"
                  variant="light"
                >
                  {currentYear}
                </Button>
              ) : (
                <Dropdown onOpenChange={setIsYearDropdownOpen}>
                  <DropdownTrigger>
                    <Button
                      disableRipple
                      className="p-0 bg-transparent data-[hover=true]:bg-transparent"
                      radius="sm"
                      variant="light"
                    >
                      <span className="inline-flex items-center gap-1">
                        <span>{currentYear}</span>
                        <FiChevronDown
                          aria-hidden="true"
                          className={[
                            "h-4 w-4 shrink-0 transform-gpu",
                            "transition-transform duration-200 ease-out",
                            "motion-reduce:transition-none motion-reduce:transform-none",
                            isYearDropdownOpen
                              ? "-translate-y-0.5 rotate-180"
                              : "translate-y-0 rotate-0",
                          ].join(" ")}
                        />
                      </span>
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu>
                    {years.map((year) => (
                      <DropdownItem
                        key={year.key}
                        textValue={year.label}
                        onPress={() => handleSelectionChange(year.key)}
                      >
                        {year.label}
                      </DropdownItem>
                    ))}
                  </DropdownMenu>
                </Dropdown>
              )}

              <Dropdown placement="bottom-end">
                <DropdownTrigger>
                  <Skeleton className="rounded-full" isLoaded={isLoaded}>
                    <Avatar
                      isBordered
                      as="button"
                      className="transition-transform"
                      color="default"
                      name={initials}
                      size="sm"
                    />
                  </Skeleton>
                </DropdownTrigger>
                <DropdownMenu aria-label="Profile Actions" variant="flat">
                  <DropdownItem
                    key="profile"
                    textValue={`${name} ${email}`}
                    className="h-14 gap-2"
                    onPress={() => navigate("/dashboard")}
                  >
                    <p className="font-semibold">{name}</p>
                    <p className="text-small text-default-500">{email}</p>
                  </DropdownItem>
                  {isAdmin ? (
                    <DropdownItem
                      key="admin"
                      textValue="Admin"
                      className="h-14 gap-2"
                      onPress={() => navigate("/admin")}
                    >
                      <p className="font-semibold">Admin</p>
                    </DropdownItem>
                  ) : (
                    <></>
                  )}
                  <DropdownItem key="logout" textValue="Log Out" color="danger" onPress={logout}>
                    Log Out
                  </DropdownItem>
                </DropdownMenu>
              </Dropdown>
            </NavbarContent>
          </Navbar>
        </div>
      ) : (
        <></>
      )}
    </>
  );
};

export default Navigation;
