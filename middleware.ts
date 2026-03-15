import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
    const token = req.headers.authorization?.slice(7) as string;
    const headerData = jwt.verify(token, process.env.JWT_SECRET!);
    const userId = headerData.userId;
    const role = headerData.role;

    if(userId && role) {
        req.userId = userId;
        req.role = role;

        next();
    }else {
        res.status(403).json({
            error: "Unauthorized access",
            statusCode: 403,
            timestamp: new Date()
        });
    }
}

export function instructorMiddleware(req: Request, res: Response, next: NextFunction) {
    const role = req.role;
    if (role !== "INSTRUCTOR"){
        res.status(403).json({
            error: "Unauthorized access",
            statusCode: 403,
            timestamp: new Date()
        });
        return;
    }
    next();
}