import { Router } from "express";

export const sessionRouter = Router();

sessionRouter.get("/", (request, response) => {
  response.json({
    user: request.currentUser,
  });
});
