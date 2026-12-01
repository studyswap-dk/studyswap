"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Coins,
  Handshake,
  Inbox,
  Menu,
  MessageCircle,
  Plus,
  ShieldCheck,
  Star,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

const navigation = [
  { href: "/posts", label: "Posts", icon: BookOpen },
  { href: "/conversations", label: "Conversations", icon: MessageCircle },
  { href: "/proposals", label: "Proposals", icon: Inbox },
  { href: "/agreements", label: "Agreements", icon: Handshake },
  { href: "/reviews", label: "Reviews", icon: Star },
  { href: "/points", label: "Points", icon: Coins },
] as const;

// F16, F21: only shown to moderators. The page checks the role itself.
const moderationItem = { href: "/moderation", label: "Moderation", icon: ShieldCheck } as const;

const NEW_POST_PATH = "/posts/new";

function isActivePath(pathname: string, href: string) {
  const isPostConversation = pathname.startsWith("/posts/") && pathname.includes("/conversations/");

  if (href === "/conversations" && isPostConversation) {
    return true;
  }

  // Creating a post has its own button, which is always highlighted, so Posts stays plain there.
  if (href === "/posts" && (isPostConversation || pathname === NEW_POST_PATH)) {
    return false;
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

// F9, NF5: the proposals waiting for the student's answer, read by a screen reader as part
// of the link or the menu button, so the number is not read on its own.
function waitingText(waiting: number) {
  return waiting === 1
    ? "1 proposal waiting for your answer"
    : `${waiting} proposals waiting for your answer`;
}

function NavigationLink({
  href,
  label,
  icon: Icon,
  pathname,
  onNavigate,
  mobile = false,
  waiting = 0,
}: {
  href: string;
  label: string;
  icon: (typeof navigation)[number]["icon"] | typeof moderationItem.icon;
  pathname: string;
  onNavigate?: () => void;
  mobile?: boolean;
  // Only for Proposals. 0 shows nothing.
  waiting?: number;
}) {
  const isActive = isActivePath(pathname, href);

  return (
    <Button
      render={<Link href={href} />}
      nativeButton={false}
      variant="ghost"
      size={mobile ? "lg" : "sm"}
      aria-current={isActive ? "page" : undefined}
      onClick={onNavigate}
      className={cn(
        "gap-1.5 rounded-[min(var(--radius-md),12px)] px-3",
        mobile && "h-12 w-full justify-start gap-3 px-4 text-base",
        isActive &&
          "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground dark:hover:bg-primary/90 dark:hover:text-primary-foreground",
      )}
    >
      <Icon data-icon="inline-start" aria-hidden="true" />
      {label}
      {waiting > 0 ? (
        <>
          {/* Inverted on the active link, which is already the primary colour. */}
          <span
            aria-hidden="true"
            className={cn(
              "min-w-5 rounded-full px-1.5 text-center text-xs leading-5 font-semibold tabular-nums",
              mobile ? "ml-auto" : "ml-0.5",
              isActive
                ? "bg-primary-foreground text-primary"
                : "bg-primary text-primary-foreground",
            )}
          >
            {waiting}
          </span>
          <span className="sr-only">, {waitingText(waiting)}</span>
        </>
      ) : null}
    </Button>
  );
}

export function DashboardNavigation({
  isModerator,
  waitingProposals,
}: {
  isModerator: boolean;
  waitingProposals: number;
}) {
  const pathname = usePathname();
  const items = isModerator ? [...navigation, moderationItem] : navigation;
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  return (
    // The full menu needs about 840 px with Moderation, and with the logo and the profile
    // menu the header needs about 1270 px. Below xl (1280 px) the pages are in the sheet,
    // so the menu does not overlap the logo on a laptop at 125 % or a projector at 1024 px.
    <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 xl:justify-center">
      <nav aria-label="Dashboard" className="hidden items-center gap-1 xl:flex">
        {items.map((item) => (
          <NavigationLink
            key={item.href}
            {...item}
            pathname={pathname}
            waiting={item.href === "/proposals" ? waitingProposals : 0}
          />
        ))}

        <Button
          render={<Link href={NEW_POST_PATH} />}
          nativeButton={false}
          size="sm"
          aria-current={pathname === NEW_POST_PATH ? "page" : undefined}
          className="gap-1.5 px-3"
        >
          <Plus data-icon="inline-start" aria-hidden="true" />
          Create post
        </Button>
      </nav>

      <Button
        render={<Link href={NEW_POST_PATH} />}
        nativeButton={false}
        variant="default"
        size="sm"
        aria-label="Create post"
        aria-current={pathname === NEW_POST_PATH ? "page" : undefined}
        className="gap-1.5 px-2 sm:px-3 xl:hidden"
      >
        {/* No data-icon here: it gives the button less padding on the left, which centres
            icon and text, but leaves the icon off centre below sm, where the text is hidden. */}
        <Plus aria-hidden="true" />
        <span className="hidden sm:inline">Create post</span>
      </Button>

      <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
        <SheetTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={
                waitingProposals > 0
                  ? `Open navigation menu, ${waitingText(waitingProposals)}`
                  : "Open navigation menu"
              }
              className="relative xl:hidden"
            />
          }
        >
          <Menu aria-hidden="true" />
          {/* Below xl the links are in the menu, so a dot on the button says that a
              proposal waits, before the menu is opened. */}
          {waitingProposals > 0 ? (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary"
            />
          ) : null}
        </SheetTrigger>
        {/* The whole screen on a phone, a panel from the left from md, where the full menu
            is not shown until xl, so a laptop or a tall screen does not get a white page. */}
        <SheetContent
          side="left"
          className="gap-0 border-r-0 p-0 data-[side=left]:w-screen data-[side=left]:sm:max-w-none data-[side=left]:md:max-w-sm"
        >
          <SheetHeader className="border-b p-5 pr-16">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SheetDescription className="sr-only">Choose a section of StudySwap.</SheetDescription>
            <Link
              href="/posts"
              aria-label="StudySwap home"
              onClick={() => setIsMobileMenuOpen(false)}
              className="w-fit"
            >
              <Image
                src="/brand/studyswap-logo-curves.svg"
                alt="StudySwap"
                width={130}
                height={34}
                className="h-8 w-auto"
              />
            </Link>
          </SheetHeader>
          <nav
            aria-label="Mobile dashboard"
            className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-5"
          >
            {items.map((item) => (
              <NavigationLink
                key={item.href}
                {...item}
                pathname={pathname}
                onNavigate={() => setIsMobileMenuOpen(false)}
                mobile
                waiting={item.href === "/proposals" ? waitingProposals : 0}
              />
            ))}
            <Separator className="my-2" />
            <Button
              render={<Link href={NEW_POST_PATH} />}
              nativeButton={false}
              size="lg"
              aria-current={pathname === NEW_POST_PATH ? "page" : undefined}
              onClick={() => setIsMobileMenuOpen(false)}
              className="w-full justify-start gap-3 rounded-[min(var(--radius-md),12px)]"
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              Create post
            </Button>
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  );
}
