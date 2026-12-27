"use client";
import { Select } from "@/components/ui/select";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LeaveEntitlements } from "./leave-entitlements";
import { WorkCalendar } from "./work-calendar";
import { LeaveAccrual } from "./leave-accrual";

interface DepartmentOption {
  id: string;
  name: string;
}

interface UserOption {
  id: string;
  name: string;
  role: string;
}

interface LeaveWorkflow {
  id: string;
  departmentId: string | null;
  approverIds: string[];
}

export default function LeaveSettingsPage() {
  const router = useRouter();
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [workflows, setWorkflows] = useState<LeaveWorkflow[]>([]);
  const [selectedDept, setSelectedDept] = useState("");
  const [selectedApproverId, setSelectedApproverId] = useState("");
  const [approvers, setApprovers] = useState<UserOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [canSetDefault, setCanSetDefault] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const workflowResponse = await fetch("/api/tenant/hr/leave-workflows");
      const workflowData = await workflowResponse.json();
      if (!workflowResponse.ok) throw new Error(workflowData.error ?? "Unable to load workflow settings");
      const loadedUsers: UserOption[] = workflowData.users || [];
      const loadedWorkflows: LeaveWorkflow[] = workflowData.workflows || [];

      setDepartments(workflowData.departments || []);
      setUsers(loadedUsers);
      setWorkflows(loadedWorkflows);
      setCanSetDefault(workflowData.canSetDefault === true);
      const defaultWorkflow = loadedWorkflows.find((workflow) => workflow.departmentId === null);
      setApprovers(
        (defaultWorkflow?.approverIds || [])
          .map((id) => loadedUsers.find((user) => user.id === id))
          .filter((user): user is UserOption => Boolean(user))
      );
    } catch (error) {
      console.error("Error loading leave workflows:", error);
      setMessage("Could not load the workflow settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const handleDepartmentChange = (departmentId: string) => {
    setSelectedDept(departmentId);
    setSelectedApproverId("");
    setMessage("");

    const workflow = workflows.find((item) => (item.departmentId || "") === departmentId);
    setApprovers(
      (workflow?.approverIds || [])
        .map((id) => users.find((user) => user.id === id))
        .filter((user): user is UserOption => Boolean(user))
    );
  };

  const handleAddApprover = () => {
    if (!selectedApproverId || approvers.some((approver) => approver.id === selectedApproverId)) return;

    const user = users.find((candidate) => candidate.id === selectedApproverId);
    if (user) {
      setApprovers((current) => [...current, user]);
      setSelectedApproverId("");
    }
  };

  const moveApprover = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= approvers.length) return;

    setApprovers((current) => {
      const updated = [...current];
      [updated[index], updated[targetIndex]] = [updated[targetIndex], updated[index]];
      return updated;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/tenant/hr/leave-workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          departmentId: selectedDept || null,
          approverIds: approvers.map((approver) => approver.id),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save workflow");

      const savedWorkflow = data.workflow as LeaveWorkflow;
      setWorkflows((current) => [
        ...current.filter((workflow) => workflow.departmentId !== savedWorkflow.departmentId),
        savedWorkflow,
      ]);
      setMessage("Workflow saved successfully.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save workflow.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <Button variant="ghost" onClick={() => router.push("/hr")} className="mb-6">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back
      </Button>
      <h1 className="text-2xl font-bold mb-6">Leave Approval Workflows</h1>

      <div className="glass-card p-6 rounded-2xl space-y-6 bg-white dark:bg-zinc-900 border">
        <div>
          <label className="font-bold text-sm">Select Department</label>
          <Select
            className="w-full h-12 rounded-xl border px-4 mt-2 outline-none dark:bg-zinc-800"
            value={selectedDept}
            onChange={(event) => handleDepartmentChange(event.target.value)}
            disabled={loading}
          >
            <option value="" disabled={!canSetDefault}>{canSetDefault ? "Default for the primary company" : "Choose a department"}</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </Select>
        </div>

        <div className="border-t pt-6">
          <label className="font-bold text-sm">Approval Sequence</label>
          <div className="flex gap-2 mt-2">
            <Select
              className="flex-1 h-12 rounded-xl border px-4 outline-none dark:bg-zinc-800"
              value={selectedApproverId}
              onChange={(event) => setSelectedApproverId(event.target.value)}
              disabled={loading}
            >
              <option value="">Select User to add...</option>
              {users
                .filter((user) => !approvers.some((approver) => approver.id === user.id))
                .map((user) => (
                  <option key={user.id} value={user.id}>{user.name} ({user.role})</option>
                ))}
            </Select>
            <Button type="button" onClick={handleAddApprover} disabled={!selectedApproverId} className="h-12">
              <Plus className="w-4 h-4 mr-2" /> Add
            </Button>
          </div>
        </div>

        <div className="space-y-3 mt-4">
          {approvers.map((approver, index) => (
            <div key={approver.id} className="flex items-center justify-between p-4 bg-[var(--surface-muted)] border rounded-xl">
              <div className="flex items-center gap-4">
                <div className="bg-indigo-500 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">
                  {index + 1}
                </div>
                <div>
                  <p className="font-bold">{approver.name}</p>
                  <p className="text-xs text-zinc-500">{approver.role}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => moveApprover(index, -1)} disabled={index === 0}>↑</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => moveApprover(index, 1)} disabled={index === approvers.length - 1}>↓</Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setApprovers((current) => current.filter((item) => item.id !== approver.id))}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))}
          {!loading && approvers.length === 0 && (
            <p className="text-sm text-zinc-500 text-center py-4">No sequence configured. A leave manager can approve the request directly.</p>
          )}
        </div>

        {message && <p role="status" className="text-sm text-center text-[var(--foreground-muted)]">{message}</p>}
        <Button onClick={handleSave} disabled={saving || loading || (!selectedDept && !canSetDefault)} className="w-full h-12 mt-6">
          <Save className="w-4 h-4 mr-2" /> {saving ? "Saving..." : "Save Workflow Sequence"}
        </Button>
      </div>
      <LeaveEntitlements />
      <WorkCalendar />
      <LeaveAccrual />
    </div>
  );
}
