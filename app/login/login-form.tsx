"use client";

import Image from "next/image";
import { useActionState } from "react";
import { REGEXP_ONLY_DIGITS } from "input-otp";

import { useTexts } from "@/components/texts/texts-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

import { loginAction } from "./actions";

// The one-time code from Neon Auth has six digits. Below sm the boxes are smaller, so all
// six fit on a 360 px phone: 6 x 40 px plus 5 x 6 px is 270 px, inside the card.
const CODE_LENGTH = 6;
const CODE_SLOTS = Array.from({ length: CODE_LENGTH }, (_, index) => index);

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, { step: "email" });
  const texts = useTexts().login;

  return (
    <main className="grid min-h-screen place-items-center bg-muted px-4 py-8">
      <section
        className="flex w-full max-w-sm flex-col items-center gap-7 rounded-2xl border bg-card px-8 py-10 text-card-foreground shadow-lg max-sm:px-6"
        aria-labelledby="login-heading"
      >
        <Image
          src="/brand/studyswap-logo-curves.svg"
          alt="StudySwap"
          width={379}
          height={100}
          priority
          className="h-auto w-52 max-w-full"
        />

        <div className="flex flex-col gap-2 text-center">
          <h1 id="login-heading" className="text-2xl font-semibold tracking-tight">
            Sign in to StudySwap
          </h1>
          <p className="text-sm text-muted-foreground">Use your AU student email to continue.</p>
        </div>

        {state.step === "email" ? (
          <form action={action} className="flex w-full flex-col gap-3">
            <input type="hidden" name="intent" value="send-code" />
            <label htmlFor="login-email" className="text-sm font-medium">
              AU student email
            </label>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="202412345@post.au.dk"
              defaultValue={state.email ?? ""}
              required
              className="h-11"
            />
            {state.error ? (
              <p className="text-sm text-destructive" role="alert">
                {texts[state.error]}
              </p>
            ) : null}
            <Button type="submit" disabled={pending} className="mt-1 h-11 text-base">
              {pending ? "Sending code..." : "Send code"}
            </Button>
          </form>
        ) : (
          <>
            <form action={action} className="flex w-full flex-col gap-3">
              <input type="hidden" name="intent" value="verify-code" />
              <input type="hidden" name="email" value={state.email} />
              <output className="text-sm text-muted-foreground">
                We sent a one-time code to{" "}
                <strong className="text-foreground">{state.email}</strong>.
              </output>
              <label htmlFor="login-code" className="text-sm font-medium">
                Code from email
              </label>
              <InputOTP
                id="login-code"
                name="code"
                maxLength={CODE_LENGTH}
                pattern={REGEXP_ONLY_DIGITS}
                autoComplete="one-time-code"
                required
                containerClassName="w-full justify-center"
              >
                <InputOTPGroup className="gap-1.5 sm:gap-2">
                  {CODE_SLOTS.map((index) => (
                    <InputOTPSlot
                      key={index}
                      index={index}
                      className="size-10 rounded-lg border text-base sm:size-11"
                    />
                  ))}
                </InputOTPGroup>
              </InputOTP>
              {state.error ? (
                <p className="text-sm text-destructive" role="alert">
                  {texts[state.error]}
                </p>
              ) : null}
              <Button type="submit" disabled={pending} className="mt-1 h-11 text-base">
                {pending ? "Signing in..." : "Sign in"}
              </Button>
            </form>
            <form action={action}>
              <input type="hidden" name="intent" value="change-email" />
              <input type="hidden" name="email" value={state.email} />
              <Button type="submit" variant="link">
                Change email address
              </Button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
