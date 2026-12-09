import express from "express";
import apiRoutes from "./api.js";
import publicRoutes from "./public.js";

const routes = express.Router();
routes.use(publicRoutes);
routes.use(apiRoutes);

export default routes;
