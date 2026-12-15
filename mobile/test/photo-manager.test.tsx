/* Photos: add (shrunk to ≤1600 px, multipart upload), remove, make main, replace in place. */
import { fireEvent, screen } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { ApiError, type Photo } from "@/api";
import { api, uploadPhoto } from "@/api/client";
import { PhotoManager } from "@/components/PhotoManager";
import { mockRoutes, renderApp } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

const manipulator = jest.requireMock<{ __ctx: { resize: jest.Mock }; ImageManipulator: { manipulate: jest.Mock } }>("expo-image-manipulator");
const pick = ImagePicker.launchImageLibraryAsync as jest.Mock;
const upload = uploadPhoto as jest.Mock;

const p = (id: string): Photo => ({ id, url: `/api/photos/${id}` });

beforeEach(() => {
  (api as jest.Mock).mockReset();
  upload.mockReset();
  pick.mockReset();
  manipulator.__ctx.resize.mockClear();
});

async function manager(photos: Photo[]) {
  const onChange = jest.fn();
  await renderApp(<PhotoManager photos={photos} onChange={onChange} />);
  return onChange;
}

it("adds a photo: picks from the library, shrinks a 4000×3000 photo to 1600 px wide, uploads, and reports the new list", async () => {
  pick.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///big.jpg", width: 4000, height: 3000 }] });
  upload.mockResolvedValue([p("a")]);
  const onChange = await manager([]);
  expect(screen.getByText("0 of 3 added")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Add your main photo"));
  expect(pick).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ["images"], exif: false }));
  expect(manipulator.ImageManipulator.manipulate).toHaveBeenCalledWith("file:///big.jpg");
  expect(manipulator.__ctx.resize).toHaveBeenCalledWith({ width: 1600 });
  expect(upload).toHaveBeenCalledWith({ uri: "file:///shrunk.jpg", name: "photo.jpg", type: "image/jpeg" });
  expect(onChange).toHaveBeenCalledWith([p("a")]);
});

it("only the next empty slot can be tapped", async () => {
  await manager([p("a")]);
  const slots = screen.getAllByLabelText("Add photo");
  expect(slots[0]!.props.accessibilityState.disabled).toBe(false);
  expect(slots[1]!.props.accessibilityState.disabled).toBe(true);
});

it("backing out of the picker does nothing", async () => {
  pick.mockResolvedValue({ canceled: true, assets: null });
  const onChange = await manager([]);
  await fireEvent.press(screen.getByLabelText("Add your main photo"));
  expect(upload).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
});

it("shows the server's reason when an upload is refused", async () => {
  pick.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///x.jpg", width: 800, height: 1000 }] });
  upload.mockRejectedValue(new ApiError(400, "That file isn't a photo we can use"));
  await manager([]);
  await fireEvent.press(screen.getByLabelText("Add your main photo"));
  expect(manipulator.__ctx.resize).not.toHaveBeenCalled(); // already small
  expect(screen.getByText("That file isn't a photo we can use")).toBeTruthy();
});

it("removes a photo", async () => {
  mockRoutes({ "DELETE /me/photos/b": { photos: [p("a"), p("c")] } });
  const onChange = await manager([p("a"), p("b"), p("c")]);
  await fireEvent.press(screen.getByLabelText("Remove photo 2"));
  expect(onChange).toHaveBeenCalledWith([p("a"), p("c")]);
});

it("makes a photo the main one, keeping the others in order", async () => {
  let ids: unknown;
  mockRoutes({ "PUT /me/photos/order": (b: { ids: string[] }) => ((ids = b.ids), { photos: b.ids.map(p) }) });
  const onChange = await manager([p("a"), p("b"), p("c")]);
  expect(screen.getByText("★ Main photo")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Make photo 3 your main photo"));
  expect(ids).toEqual(["c", "a", "b"]);
  expect(onChange).toHaveBeenCalledWith([p("c"), p("a"), p("b")]);
});

it("replaces a photo in the same place: pick, then delete the old one, upload, and move the new one into its slot", async () => {
  pick.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///new.jpg", width: 1200, height: 1500 }] });
  const order: string[] = [];
  let ids: unknown;
  mockRoutes({
    "DELETE /me/photos/a": () => (order.push("delete"), { photos: [p("b"), p("c")] }),
    "PUT /me/photos/order": (b: { ids: string[] }) => ((ids = b.ids), { photos: b.ids.map(p) }),
  });
  upload.mockImplementation(async () => (order.push("upload"), [p("b"), p("c"), p("n")]));
  const onChange = await manager([p("a"), p("b"), p("c")]);
  await fireEvent.press(screen.getByLabelText("Replace photo 1"));
  expect(order).toEqual(["delete", "upload"]);
  expect(ids).toEqual(["n", "b", "c"]);
  expect(onChange).toHaveBeenCalledWith([p("n"), p("b"), p("c")]);
});

it("replacing: backing out of the picker keeps the old photo", async () => {
  pick.mockResolvedValue({ canceled: true });
  await manager([p("a"), p("b"), p("c")]);
  await fireEvent.press(screen.getByLabelText("Replace photo 2"));
  expect(api).not.toHaveBeenCalled();
});
