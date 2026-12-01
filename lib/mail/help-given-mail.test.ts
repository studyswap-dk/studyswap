import { describe, expect, it } from "vitest";

import { en } from "@/lib/texts/en";

import { escapeHtml, helpGivenMail as build, type HelpGivenMailInput } from "./help-given-mail";

const helpGivenMail = (input: HelpGivenMailInput) => build(input, en.mail.helpGiven);

const input: HelpGivenMailInput = {
  receiverName: "Test Receiver",
  helperName: "Test Helper",
  postTitle: "Help with SQL joins",
  // 11:10 in Copenhagen.
  helperConfirmedAt: new Date("2026-12-01T10:10:00Z"),
  appUrl: "https://dev.studyswap.dk",
};

describe("helpGivenMail", () => {
  it("NF5.2: greets the receiver and names the helper and the post, in both parts", () => {
    const { text, html } = helpGivenMail(input);
    expect(text).toContain("Hello Test Receiver,");
    expect(text).toContain('Test Helper has marked the help on "Help with SQL joins" as given.');
    expect(html).toContain("Hello <strong>Test Receiver</strong>,");
    expect(html).toContain(
      "<strong>Test Helper</strong> has marked the help on &quot;<strong>Help with SQL joins</strong>&quot; as given.",
    );
  });

  it("NF5.2, F13: gives the moment the points are released, 24 hours later in Danish time", () => {
    const { text, html } = helpGivenMail(input);
    expect(text).toContain("2 Dec 2026 at 11:10 (Danish time)");
    expect(html).toContain("2 Dec 2026 at 11:10");
  });

  it("F13: counts 24 hours, not a calendar day, across the end of summer time", () => {
    // 00:00 on 25 October in Copenhagen, the day with 25 hours.
    const mail = helpGivenMail({ ...input, helperConfirmedAt: new Date("2026-10-24T22:00:00Z") });
    expect(mail.text).toContain("25 Oct 2026 at 23:00 (Danish time)");
  });

  it("NF5.2: links to the agreements in the environment it was sent from", () => {
    const { text, html } = helpGivenMail(input);
    expect(text).toContain("Open your agreements: https://dev.studyswap.dk/agreements");
    expect(html).toContain('href="https://dev.studyswap.dk/agreements"');
    const production = helpGivenMail({ ...input, appUrl: "https://studyswap.dk/" });
    expect(production.text).toContain("Open your agreements: https://studyswap.dk/agreements");
  });

  it("NF5.2: keeps names and titles out of the subject", () => {
    const mail = helpGivenMail({ ...input, helperName: "Name", postTitle: "Title" });
    expect(mail.subject).toBe("The help on your agreement has been marked as given");
  });

  it("NF5.2: shows HTML in a title or a name as text, never as markup", () => {
    const mail = helpGivenMail({
      ...input,
      receiverName: "<b>Receiver</b>",
      helperName: '<img src="x">',
      postTitle: '<a href="https://example.com">Click</a>',
    });
    expect(mail.html).not.toContain("<b>Receiver</b>");
    expect(mail.html).not.toContain("<img");
    expect(mail.html).not.toContain('<a href="https://example.com">');
    expect(mail.html).toContain("&lt;a href=&quot;https://example.com&quot;&gt;Click&lt;/a&gt;");
    // The plain text has no markup to escape, so it shows the title as written.
    expect(mail.text).toContain('<a href="https://example.com">Click</a>');
  });

  it("NF5.2: puts a title with line breaks on one line", () => {
    const mail = helpGivenMail({ ...input, postTitle: "SQL\n\nVisit example.com\r\nnow" });
    expect(mail.text).toContain('on "SQL Visit example.com now" as given.');
  });

  it("NF5.2: greets without a name, and calls a helper without a name a student", () => {
    const { text, html } = helpGivenMail({ ...input, receiverName: " ", helperName: "  " });
    expect(text).toContain("Hello,\n");
    expect(text).toContain("A student has marked");
    expect(html).toContain("<p>Hello,</p>");
  });

  it("NF5.2: leaves words in braces in a title as they are", () => {
    const mail = helpGivenMail({ ...input, postTitle: "{link} and {releaseAt}" });
    expect(mail.text).toContain('on "{link} and {releaseAt}" as given.');
  });

  it("NF5.2: fills every word in braces in both parts", () => {
    const { text, html } = helpGivenMail(input);
    expect(text).not.toMatch(/\{\w+\}/);
    expect(html).not.toMatch(/\{\w+\}/);
  });

  it("NF5.2: says that the mail cannot be answered", () => {
    expect(helpGivenMail(input).text).toContain("cannot be answered");
  });
});

describe("escapeHtml", () => {
  it("NF5.2: escapes the five characters that mean something in HTML", () => {
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });

  it("NF5.2: escapes an ampersand that is already part of an entity, so it is shown as written", () => {
    expect(escapeHtml("&lt;")).toBe("&amp;lt;");
  });
});
