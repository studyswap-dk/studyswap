// The id of a card's title, which useAnswerFocus moves focus to after an action, from
// the id of what the card shows. The card and the actions in it both know that id, so
// they agree on the title's id without passing it around. Not in use-confirm-focus.ts,
// because the cards are Server Components, and a function from a "use client" module
// cannot be called on the server.
export function cardTitleId(id: string) {
  return `card-title-${id}`;
}
