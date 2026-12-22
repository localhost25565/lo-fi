/**
 * Text of the game's two web pages: the privacy policy and the page to ask for
 * an account to be deleted without the game. Kept with the rest of the
 * player-facing text so it can be translated in one place. What it lists must
 * match what the game really sends (GAME_PLAN.md, "Privacy and store release").
 */

/** The game's name on its pages, until the final name is chosen. */
export const GAME_NAME = "lo-fi";

export const PRIVACY_TEXT = {
  title: "Privacy policy",
  updated: "Last updated: December 2026",
  intro:
    "This game is made for everyone, children included. It collects as little as it can: you can play the whole game without going online, and nothing about you leaves your device unless you choose to play online.",
  neverTitle: "What the game never does",
  never: [
    "No ads, and no ad or tracking companies.",
    "No location.",
    "No personal information: it never asks for your real name, email, phone number, contacts or photos.",
    "No device fingerprinting. Telling a phone from a computer only changes the layout, on your device; it is never sent anywhere.",
    "No chat or messages between players.",
    "No analytics.",
  ],
  offlineTitle: "Playing offline",
  offline:
    "Your game and your settings are saved on your device only (in the browser's storage). We can't see them. Deleting the game, or clearing the site's data, deletes them.",
  onlineTitle: "What the game sends when you play online",
  onlineIntro:
    "Online play (cloud save, friends, visiting and trading) is your choice. When you turn it on, the game sends our server only what those features need:",
  tableHead: ["Data", "Why"] as const,
  online: [
    ["An in-game name you choose", "How other players see you. Please don't use your real name."],
    [
      "A login token",
      "A random code made by the game that signs you in. The server keeps only a scrambled form of it.",
    ],
    ["A friend code", "A random code the server makes, so friends can add you."],
    [
      "Your saved game, with your pets and their names",
      "Your cloud save, so you can carry on on another device. Friends see your home and pets' names when they visit or trade.",
    ],
    [
      "Friends, friend requests, trades and blocked players",
      "So friends, trading and blocking work.",
    ],
    [
      "Reports you make",
      "Which player (or pet name) you reported and why, chosen from a list, so we can remove names that break the rules.",
    ],
  ] as const,
  serverNote:
    "Like every web server, ours sees your device's internet (IP) address while it answers a request. We use it only to stop too many requests at once, keep it in memory for a few minutes, and never store it.",
  purchases:
    "There are no purchases in the game. If any are added, this page will say what they need before they are.",
  sharingTitle: "Who we share it with",
  sharing:
    "Nobody. We don't sell or share your data. It is kept on the server that runs the game's online features and its database.",
  keepTitle: "How long we keep it",
  keep: "Until you delete your account. Reports are kept until they are handled, then removed with the account they're about.",
  deleteTitle: "Deleting your account",
  delete:
    "In the game: Settings → Online account → Delete online account. This deletes everything the server holds for you, straight away. Without the game, ask on the account deletion page (linked below when the game has online play).",
  deleteLink: "Ask for your account to be deleted",
  childrenTitle: "Children",
  children:
    "Because the game never collects personal information, a child can play online without sharing who they are. Names are checked by a word filter, and any player can report or block another.",
  changesTitle: "Changes",
  changes: "If what the game sends ever changes, we'll update this page first.",
};

export const DELETION_TEXT = {
  title: "Delete your account",
  intro:
    "The quickest way is in the game: Settings → Online account → Delete online account. It deletes everything straight away.",
  withoutGame:
    "No longer have the game? Ask here. We never had your email, so we can't write back: instead, your account is deleted 30 days after you ask, unless someone signs in to it before then (that cancels the request, so nobody can delete an account that's still played).",
  whatGoes:
    "Deleting removes your in-game name, friend code, login, cloud save and pets, friends, requests, trades, blocks and reports.",
  code: "Your friend code",
  codeHint: "Shown in the game under Friends, like K7M2-QX9P.",
  name: "Your in-game name",
  submit: "Ask to delete my account",
  done: "Thanks. If that friend code and name match an account, it will be deleted in 30 days unless someone signs in to it before then.",
  back: "Privacy policy",
  tooMany: "Too many requests. Please wait a minute and try again.",
};
