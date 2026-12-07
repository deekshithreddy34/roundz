import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fail, mockFetch } from "./helpers";
import { BioEditor } from "../src/components/BioEditor";
import { PlaceEditor } from "../src/components/PlaceEditor";
import { LocationEditor } from "../src/components/LocationEditor";
import { PhotoGallery } from "../src/components/PhotoGallery";

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false, getPlatform: () => "web" } }));

describe("bio editor", () => {
  it("saves a new bio and counts characters", async () => {
    const onSaved = vi.fn();
    const { calls } = mockFetch({ "PUT /me/bio": { ok: true } });
    render(<BioEditor bio={null} onSaved={onSaved} />);
    const box = screen.getByLabelText("Your bio");
    expect(screen.getByRole("button", { name: "Save bio" })).toBeDisabled(); // nothing changed yet
    await userEvent.type(box, "Coffee snob");
    expect(screen.getByText("11/300 · shown under your photos")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save bio" }));
    await screen.findByText("Saved");
    expect(calls[0]!.body).toEqual({ bio: "Coffee snob" });
    expect(onSaved).toHaveBeenCalled();
  });

  it("stops at 300 characters", async () => {
    render(<BioEditor bio={null} onSaved={() => {}} />);
    expect(screen.getByLabelText("Your bio")).toHaveAttribute("maxLength", "300");
  });

  it("shows the server's error", async () => {
    mockFetch({ "PUT /me/bio": fail(400, "Keep your bio under 300 characters") });
    render(<BioEditor bio="old" onSaved={() => {}} />);
    await userEvent.type(screen.getByLabelText("Your bio"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Save bio" }));
    expect(await screen.findByText("Keep your bio under 300 characters")).toBeInTheDocument();
  });
});

describe("place editor", () => {
  it("saves a college by name", async () => {
    const onSaved = vi.fn();
    const { calls } = mockFetch({ "PUT /me/place": { ok: true }, "GET /places": [] });
    render(<PlaceEditor place={null} onSaved={onSaved} />);
    await userEvent.type(screen.getByLabelText("Name"), "Christ University");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved");
    expect(calls.find((c) => c.method === "PUT")!.body).toEqual({ kind: "COLLEGE", name: "Christ University" });
    expect(onSaved).toHaveBeenCalled();
  });

  it("switches to work or a hangout", async () => {
    const { calls } = mockFetch({ "PUT /me/place": { ok: true }, "GET /places": [] });
    render(<PlaceEditor place={null} onSaved={() => {}} />);
    await userEvent.click(screen.getByLabelText("Work"));
    expect(screen.getByLabelText("Name")).toHaveAttribute("placeholder", "e.g. Infosys, Whitefield");
    await userEvent.type(screen.getByLabelText("Name"), "Acme Labs");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved");
    expect(calls.find((c) => c.method === "PUT")!.body.kind).toBe("WORK");
  });

  it("suggests names other members use, and fills one in when tapped", async () => {
    mockFetch({ "GET /places": ["Christ University", "Christ College"] });
    render(<PlaceEditor place={null} onSaved={() => {}} />);
    await userEvent.type(screen.getByLabelText("Name"), "chr");
    await userEvent.click(await screen.findByRole("button", { name: "Christ University" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Christ University");
  });

  it("needs at least 2 letters", async () => {
    mockFetch({ "GET /places": [] });
    render(<PlaceEditor place={null} onSaved={() => {}} />);
    await userEvent.type(screen.getByLabelText("Name"), "x");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("removes a saved place", async () => {
    const { calls } = mockFetch({ "PUT /me/place": { ok: true }, "GET /places": [] });
    render(<PlaceEditor place={{ kind: "WORK", name: "Acme" }} onSaved={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    await screen.findByText("Removed");
    expect(calls[0]!.body).toEqual({ kind: null });
  });
});

describe("location", () => {
  function stubGeo(impl: (ok: PositionCallback, err: PositionErrorCallback) => void) {
    vi.stubGlobal("navigator", { ...navigator, geolocation: { getCurrentPosition: impl } });
  }

  it("saves the device's location when allowed", async () => {
    stubGeo((ok) => ok({ coords: { latitude: 12.97, longitude: 77.59 } } as GeolocationPosition));
    const onSaved = vi.fn();
    const { calls } = mockFetch({ "PUT /me/location": { ok: true } });
    render(<LocationEditor savedAt={null} onSaved={onSaved} />);
    expect(screen.getByText("Not shared yet.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Use my current location" }));
    await screen.findByText("Location saved");
    expect(calls[0]!.body).toEqual({ lat: 12.97, lng: 77.59 });
    expect(onSaved).toHaveBeenCalled();
  });

  it("explains how to fix a blocked permission", async () => {
    stubGeo((_ok, err) => err({ code: 1 } as GeolocationPositionError));
    render(<LocationEditor savedAt={null} onSaved={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Use my current location" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/blocked for this site/);
  });

  it("shows when it was saved, and removes it", async () => {
    const { calls } = mockFetch({ "DELETE /me/location": { ok: true } });
    render(<LocationEditor savedAt="2026-12-01T10:00:00Z" onSaved={() => {}} />);
    expect(screen.getByText(/Saved on/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update to where I am now" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(calls[0]!.method).toBe("DELETE"));
  });
});

describe("partner card", () => {
  it("shows name, place, rough distance and bio", () => {
    render(<PhotoGallery photos={["/a.jpg", "/b.jpg"]} name="Raj" bio="Chef by night" place={{ kind: "COLLEGE", name: "X College" }} distance="Under 5 km away" />);
    expect(screen.getByText("Raj")).toBeInTheDocument();
    expect(screen.getByText("Studies at")).toBeInTheDocument();
    expect(screen.getByText("X College")).toBeInTheDocument();
    expect(screen.getByText("Under 5 km away")).toBeInTheDocument();
    expect(screen.getByText("About Raj")).toBeInTheDocument();
    expect(screen.getByText("Chef by night")).toBeInTheDocument();
  });

  it("flips between photos", async () => {
    render(<PhotoGallery photos={["/a.jpg", "/b.jpg", "/c.jpg"]} name="Raj" />);
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Raj, photo 1 of 3");
    await userEvent.click(screen.getByRole("button", { name: "Next photo" }));
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Raj, photo 2 of 3");
    await userEvent.click(screen.getByRole("button", { name: "Previous photo" }));
    await userEvent.click(screen.getByRole("button", { name: "Previous photo" }));
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Raj, photo 1 of 3");
  });

  it("shows nothing extra when there's no bio, place or distance", () => {
    render(<PhotoGallery photos={[]} name="Raj" />);
    expect(screen.queryByText(/About/)).toBeNull();
    expect(screen.getByText("R")).toBeInTheDocument(); // initial when no photo
  });

  it.each([
    ["WORK", "Works at"],
    ["HANGOUT", "Often at"],
  ] as const)("labels %s places", (kind, label) => {
    render(<PhotoGallery photos={[]} name="Raj" place={{ kind, name: "Somewhere" }} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
