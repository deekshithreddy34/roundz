/** Jest manual mock: tests answer requests with mockRoutes() from test/helpers. */
export { ApiError } from "../errors";
export const api = jest.fn(async () => {
  throw new Error("api() not mocked for this test");
});
export const uploadPhoto = jest.fn();
