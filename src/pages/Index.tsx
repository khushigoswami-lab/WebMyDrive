import Landing from "./Landing";

// The public website always renders at "/", even when an admin/user session is
// active in another tab — dashboards are reached via their own routes.
export default function Index() {
  return <Landing />;
}
