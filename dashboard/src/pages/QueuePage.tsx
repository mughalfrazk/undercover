import { useState } from "react";
import { Link } from "react-router";
import { api, type ClaimSummary, type Status } from "../api";
import { Message } from "../components/Message";
import {
  decisionLabels,
  label,
  money,
  shortDate,
  statusLabels,
} from "../format";
import { REFRESH_MS, useLoad } from "../useLoad";

const PAGE_SIZE = 12;

// The filters, in the order the queue lists the claims
const states: Status[] = [
  "waiting_for_sign_off",
  "in_progress",
  "waiting",
  "decided",
];

function queueOrder(a: ClaimSummary, b: ClaimSummary): number {
  return (
    states.indexOf(a.status) - states.indexOf(b.status) ||
    a.submitted_on.localeCompare(b.submitted_on)
  );
}

function State({ claim }: Readonly<{ claim: ClaimSummary }>) {
  if (claim.status === "waiting_for_sign_off")
    return (
      <Link className="sign-button" to={`/claims/${claim.claim_id}`}>
        Review and sign
      </Link>
    );
  if (claim.status === "decided" && claim.decision)
    return (
      <span className={`state-${claim.decision}`}>
        {decisionLabels[claim.decision]}
      </span>
    );
  return (
    <span className={`state-${claim.status}`}>
      {statusLabels[claim.status]}
    </span>
  );
}

function Payout({ claim }: Readonly<{ claim: ClaimSummary }>) {
  if (claim.payout === null || claim.decision !== "approve") return null;
  const less = claim.amount_claimed - claim.payout;
  return (
    <>
      <strong>{money(claim.payout)}</strong>
      {less > 0 && <div className="sub">{money(less)} less</div>}
    </>
  );
}

export function QueuePage() {
  const { data: claims, error } = useLoad(api.listClaims, REFRESH_MS);
  const [filter, setFilter] = useState<Status | null>(null);
  const [showAll, setShowAll] = useState(false);
  if (!claims) return <Message error={error} />;

  const listed = claims
    .filter((c) => filter === null || c.status === filter)
    .sort(queueOrder);
  const shown = showAll ? listed : listed.slice(0, PAGE_SIZE);
  const filters: [Status | null, string, number][] = [
    [null, "All", claims.length],
    ...states.map((status): [Status, string, number] => [
      status,
      statusLabels[status],
      claims.filter((c) => c.status === status).length,
    ]),
  ];

  return (
    <>
      <div className="queue-heading">
        <h1>Claims queue</h1>
        <div className="filters" role="group" aria-label="Show claims">
          {filters.map(([status, name, count]) => (
            <button
              type="button"
              key={name}
              className="filter"
              aria-pressed={filter === status}
              onClick={() => {
                setFilter(status);
                setShowAll(false);
              }}
            >
              {name} <span className="count">{count}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="table-scroll">
        <table className="table queue">
          <thead>
            <tr>
              <th>Claim</th>
              <th>Customer</th>
              <th>What happened</th>
              <th>Submitted</th>
              <th className="num">Claimed</th>
              <th className="num">Payout</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((claim) => (
              <tr
                key={claim.claim_id}
                className={
                  claim.status === "waiting_for_sign_off" ? "sign-off-row" : ""
                }
              >
                <td className="nowrap">
                  <Link
                    className="claim-link mono"
                    to={`/claims/${claim.claim_id}`}
                  >
                    {claim.claim_id}
                  </Link>
                </td>
                <td className="customer">{claim.customer_name}</td>
                <td>
                  {claim.summary}
                  <div className="sub">{label(claim.claim_type)}</div>
                </td>
                <td className="nowrap">{shortDate(claim.submitted_on)}</td>
                <td className="num">{money(claim.amount_claimed)}</td>
                <td className="num">
                  <Payout claim={claim} />
                </td>
                <td className="nowrap">
                  <State claim={claim} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="queue-footer">
        <span className="muted small">
          Showing {shown.length} of {listed.length}
        </span>
        {shown.length < listed.length && (
          <button
            type="button"
            className="more"
            onClick={() => {
              setShowAll(true);
            }}
          >
            Show {listed.length - shown.length} more
          </button>
        )}
      </div>
    </>
  );
}
