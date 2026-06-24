import { test, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { ToolInvocationBadge } from "../ToolInvocationBadge";

afterEach(() => {
  cleanup();
});

test("str_replace_editor create shows Creating label", () => {
  render(<ToolInvocationBadge toolName="str_replace_editor" args={{ command: "create", path: "/App.jsx" }} state="result" />);
  expect(screen.getByText("Creating /App.jsx")).toBeDefined();
});

test("str_replace_editor str_replace shows Editing label", () => {
  render(<ToolInvocationBadge toolName="str_replace_editor" args={{ command: "str_replace", path: "/App.jsx" }} state="result" />);
  expect(screen.getByText("Editing /App.jsx")).toBeDefined();
});

test("str_replace_editor insert shows Editing label", () => {
  render(<ToolInvocationBadge toolName="str_replace_editor" args={{ command: "insert", path: "/App.jsx" }} state="result" />);
  expect(screen.getByText("Editing /App.jsx")).toBeDefined();
});

test("str_replace_editor view shows Viewing label", () => {
  render(<ToolInvocationBadge toolName="str_replace_editor" args={{ command: "view", path: "/App.jsx" }} state="result" />);
  expect(screen.getByText("Viewing /App.jsx")).toBeDefined();
});

test("file_manager rename shows Renaming label", () => {
  render(<ToolInvocationBadge toolName="file_manager" args={{ command: "rename", path: "/App.jsx" }} state="result" />);
  expect(screen.getByText("Renaming /App.jsx")).toBeDefined();
});

test("file_manager delete shows Deleting label", () => {
  render(<ToolInvocationBadge toolName="file_manager" args={{ command: "delete", path: "/App.jsx" }} state="result" />);
  expect(screen.getByText("Deleting /App.jsx")).toBeDefined();
});

test("unknown tool falls back to tool name", () => {
  render(<ToolInvocationBadge toolName="some_unknown_tool" args={{}} state="result" />);
  expect(screen.getByText("some_unknown_tool")).toBeDefined();
});

test("state=call shows loading spinner", () => {
  render(<ToolInvocationBadge toolName="str_replace_editor" args={{ command: "create", path: "/App.jsx" }} state="call" />);
  expect(screen.getByTestId("loading-spinner")).toBeDefined();
});

test("state=result shows success indicator", () => {
  render(<ToolInvocationBadge toolName="str_replace_editor" args={{ command: "create", path: "/App.jsx" }} state="result" />);
  expect(screen.getByTestId("success-indicator")).toBeDefined();
});
