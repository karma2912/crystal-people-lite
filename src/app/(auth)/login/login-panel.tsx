"use client";

import { Loader2Icon, LogInIcon, SparklesIcon } from "lucide-react";
import { useActionState, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";

import { login, type LoginState } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Role } from "@/lib/types";

export interface LoginPerson {
  id: string;
  name: string;
  designation: string | null;
  role: Role;
}

const initialState: LoginState = { error: null };

export function LoginPanel({ people }: { people: LoginPerson[] }) {
  const [state, formAction, isPending] = useActionState(login, initialState);
  // Controlled so the selection survives React's form reset after a failed attempt.
  const [personId, setPersonId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // Next.js keeps visited routes mounted but hidden (<Activity>). When this page
  // is hidden (after login), wipe the form so the next person at a shared
  // terminal never sees the previous name, PIN or error.
  useLayoutEffect(() => {
    const form = formRef.current;
    return () => {
      form?.reset();
      setPersonId(null);
    };
  }, []);
  const [dismissedState, setDismissedState] = useState<LoginState | null>(null);
  useLayoutEffect(() => () => setDismissedState(state), [state]);
  const error = state !== dismissedState ? state.error : null;

  const byName = (a: LoginPerson, b: LoginPerson) => a.name.localeCompare(b.name);
  const managers = people.filter((p) => p.role === "manager").sort(byName);
  const employees = people.filter((p) => p.role === "employee").sort(byName);
  const labels = Object.fromEntries(people.map((p) => [p.id, p.name]));

  return (
    <div className="space-y-4">
      {/* Reviewers land here first: one-click demo access sits above the regular sign-in. */}
      <Card className="border-2 border-brand/40 bg-brand-soft/60 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SparklesIcon aria-hidden className="size-4 text-brand" />
            Demo access for reviewers
          </CardTitle>
          <CardDescription>One click, no PIN needed.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <form action={formAction}>
            <input type="hidden" name="demo" value="manager" />
            <SubmitButton disabled={isPending} className="h-10 w-full justify-start">
              <LogInIcon aria-hidden /> Enter as Manager — Ananya Sen
            </SubmitButton>
          </form>
          <form action={formAction}>
            <input type="hidden" name="demo" value="employee" />
            <SubmitButton variant="outline" disabled={isPending} className="h-10 w-full justify-start bg-background">
              <LogInIcon aria-hidden /> Enter as Employee — Sanjay Yadav
            </SubmitButton>
          </form>
          <p className="pt-1 text-xs text-muted-foreground">Demo data only · PIN for all users: 1234</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>Or choose your name and enter your 4-digit PIN.</CardDescription>
        </CardHeader>
        <CardContent>
          <form ref={formRef} action={formAction} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="person">Name</Label>
              <Select name="personId" items={labels} value={personId} onValueChange={setPersonId} required>
                <SelectTrigger id="person" className="h-10 w-full">
                  <SelectValue placeholder="Select your name" />
                </SelectTrigger>
                <SelectContent className="max-h-80">
                  <SelectGroup>
                    <SelectLabel>Manager</SelectLabel>
                    {managers.map((person) => (
                      <PersonItem key={person.id} person={person} />
                    ))}
                  </SelectGroup>
                  <SelectSeparator />
                  <SelectGroup>
                    <SelectLabel>Employees</SelectLabel>
                    {employees.map((person) => (
                      <PersonItem key={person.id} person={person} />
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="pin">PIN</Label>
              <Input
                id="pin"
                name="pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                pattern="\d{4}"
                minLength={4}
                maxLength={4}
                placeholder="••••"
                required
                className="h-10 tracking-[0.4em]"
                aria-describedby={error ? "login-error" : undefined}
              />
            </div>

            {error && (
              <p id="login-error" role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            )}

            <SubmitButton disabled={isPending} className="h-10 w-full">
              <LogInIcon /> Sign in
            </SubmitButton>
          </form>
        </CardContent>
      </Card>

    </div>
  );
}

function PersonItem({ person }: { person: LoginPerson }) {
  return (
    <SelectItem value={person.id}>
      <span className="flex flex-col">
        <span>{person.name}</span>
        {person.designation && <span className="text-xs text-muted-foreground">{person.designation}</span>}
      </span>
    </SelectItem>
  );
}

/** Shows a spinner while its own form is submitting. */
function SubmitButton({ children, disabled, ...props }: ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || disabled} aria-busy={pending} {...props}>
      {pending ? (
        <>
          <Loader2Icon className="animate-spin" /> Signing in…
        </>
      ) : (
        children
      )}
    </Button>
  );
}
