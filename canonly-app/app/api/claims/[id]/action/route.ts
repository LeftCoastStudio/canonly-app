import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { one, run, now, audit, approvalState, type Claim } from "@/lib/db";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const form = await req.formData();
  const action = String(form.get("action") ?? "");
  const s = requireSession(req, action === "approve" ? ["legal", "medical"] : undefined);
  if (s instanceof Response) return s;

  const c = one<Claim>("SELECT * FROM claims WHERE id=? AND org_id=?", params.id, s.org);
  if (!c) return new Response("Not found", { status: 404 });

  if (action === "approve" && c.status === "in_review") {
    // Which dimension is being approved? Reviewers approve their own dimension;
    // admins must name one explicitly.
    const dimension = String(form.get("dimension") || (s.role === "legal" || s.role === "medical" ? s.role : ""));
    if (!dimension) return new Response("Admin approvals must specify a dimension", { status: 400 });
    if (s.role !== "admin" && s.role !== dimension) {
      return new Response(`Role '${s.role}' cannot approve the '${dimension}' dimension`, { status: 403 });
    }
    const state = approvalState(c);
    if (!state.required.includes(dimension)) {
      return new Response(`This claim does not require '${dimension}' approval`, { status: 400 });
    }
    if (state.granted[dimension]) {
      return new Response(`'${dimension}' already approved`, { status: 409 });
    }
    run("INSERT INTO approvals (org_id, entity_id, dimension, approved_by, created_at) VALUES (?,?,?,?,?)",
      s.org, c.id, dimension, s.name, now());
    audit(s.org, s.name, "claim", c.id, `claim.approved_${dimension}`, { substantiation: c.substantiation_note });

    const after = approvalState(c);
    if (after.pending.length === 0) {
      run("UPDATE claims SET status='approved', updated_at=? WHERE id=?", now(), c.id);
      audit(s.org, s.name, "claim", c.id, "claim.fully_approved", { matrix: after.required });
    }
  } else if (action === "retire") {
    run("UPDATE claims SET status='retired', updated_at=? WHERE id=?", now(), c.id);
    audit(s.org, s.name, "claim", c.id, "claim.retired");
  } else {
    return new Response("Unsupported action for current status", { status: 400 });
  }
  const back = req.headers.get("referer") ?? new URL("/claims", req.url).toString();
  return NextResponse.redirect(back, 303);
}
