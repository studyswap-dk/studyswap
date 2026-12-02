"use client";

import Link from "next/link";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import type { ConversationLastMessage } from "@/lib/conversations";
import { formatMessageTime } from "@/lib/dates";
import { initials } from "@/lib/initials";

// F10: one conversation in a list: the other student, a line about what the
// conversation is about, and the last message. Every list of conversations uses it, so
// they look the same. F9: a conversation with a running agreement is marked, so the
// author of a post seeking help can tell the student they have the agreement with from
// the ones whose proposals were declined.
export function ConversationItem({
  href,
  name,
  about,
  lastMessage,
  closed = false,
  agreement = false,
  active = false,
  now,
}: {
  href: string;
  name: string;
  // The other student's programme on a post, or the title of the post in /conversations.
  about: string | null;
  lastMessage: ConversationLastMessage | null;
  closed?: boolean;
  // F9: the two have an agreement on the post that is still running.
  agreement?: boolean;
  active?: boolean;
  now: Date;
}) {
  return (
    <Item
      size="sm"
      variant={active ? "muted" : "default"}
      aria-current={active ? "page" : undefined}
      render={<Link href={href} />}
    >
      <ItemMedia>
        <Avatar className="size-9">
          <AvatarFallback>{initials(name)}</AvatarFallback>
        </Avatar>
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="w-full truncate">{name}</ItemTitle>
        {about ? <ItemDescription className="truncate">{about}</ItemDescription> : null}
        {lastMessage ? (
          <ItemDescription className="truncate">
            {lastMessage.fromMe ? "You: " : null}
            {lastMessage.body}
          </ItemDescription>
        ) : null}
      </ItemContent>
      {lastMessage || agreement || closed ? (
        <ItemActions className="flex-col items-end gap-1 self-start text-xs text-muted-foreground">
          {lastMessage ? (
            <time dateTime={lastMessage.createdAt.toISOString()}>
              {formatMessageTime(lastMessage.createdAt, now)}
            </time>
          ) : null}
          {/* The same colour as the proposals waiting on a post: something that needs the
              student. It also stands out on the open conversation, whose background is grey. */}
          {agreement ? (
            <Badge>
              Agreement<span className="sr-only"> with this student</span>
            </Badge>
          ) : null}
          {closed ? <Badge variant="outline">Closed</Badge> : null}
        </ItemActions>
      ) : null}
    </Item>
  );
}
