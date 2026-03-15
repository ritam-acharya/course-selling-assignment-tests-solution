import { password } from "bun";
import z from "zod";


export const signupSchema = z.object({
    email: z.string().email(),
    password: z.string().min(6),
    name: z.string(),
    role: z.string()
});

export const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(6)
});


export const createCourseSchema = z.object({
    title: z.string(),
    description: z.string().min(1),
    price: z.int()
});


export const createLessonSchema = z.object({
    title: z.string(),
    content: z.string(),
    courseId: z.string()
});


export const purchaseCourseSchema = z.object({
    courseId: z.string()
});