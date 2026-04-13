import { Switch, Route, Router } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider } from "@/lib/authContext";
import Feed from "@/pages/Feed";
import Profile from "@/pages/Profile";
import PrayerDetail from "@/pages/PrayerDetail";
import Signup from "@/pages/Signup";
import NotFound from "@/pages/not-found";

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router hook={useHashLocation}>
          <Switch>
            <Route path="/" component={Feed} />
            <Route path="/prayer/:id" component={PrayerDetail} />
            <Route path="/profile" component={Profile} />
            <Route path="/signup" component={Signup} />
            <Route component={NotFound} />
          </Switch>
        </Router>
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  );
}
