"use client";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  Label,
  Switch,
  toast,
} from "@workflow/ui";
import { Blocks } from "lucide-react";
import { useState } from "react";

export function ComponentPreview() {
  const [message, setMessage] = useState("Hello from Workflow Engine");
  const [success, setSuccess] = useState(true);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="lg" variant="secondary">
          <Blocks className="size-5" />
          Preview components
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Component preview</DialogTitle>
          <DialogDescription>
            Try a notification using the shared UI components.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!message.trim()) return;
            if (success) toast.success(message.trim());
            else toast(message.trim());
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="message">Message</Label>
            <Input
              id="message"
              value={message}
              maxLength={100}
              onChange={(event) => setMessage(event.target.value)}
            />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="success">Show success icon</Label>
            <Switch
              id="success"
              checked={success}
              onCheckedChange={setSuccess}
            />
          </div>
          <Button
            className="justify-self-end"
            type="submit"
            disabled={!message.trim()}
          >
            Show notification
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
