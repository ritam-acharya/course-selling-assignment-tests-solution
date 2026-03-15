
import express from "express";
import dotenv from "dotenv";
import { createCourseSchema, createLessonSchema, loginSchema, purchaseCourseSchema, signupSchema } from "./zodSchema";
import bcrypt from "bcrypt";
import { client } from "./lib/prisma";
import jwt from "jsonwebtoken";
import { authMiddleware, instructorMiddleware } from "./middleware";

const app = express();

dotenv.config();
app.use(express.json());


app.post("/auth/signup", async (req, res) => {
    try {
        const parsedData = signupSchema.safeParse(req.body);
        if (!parsedData.success){
            res.status(402).json({
                error: "Incomplete details",
                statusCode: 402,
                timestamp: new Date()
            });
            return;
        }

        const { email, name, password, role } = parsedData.data;

        if (role !== "STUDENT" && role !== 'INSTRUCTOR'){
            res.status(401).json({
                error: "invalid role",
                statusCode: 401,
                timestamp: new Date()
            });
            return;
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const existUser = await client.user.findFirst({
            where: {
                email: email
            }
        });

        if (existUser) {
            res.status(403).json({
                error: "This email already exists",
                statusCode: 403,
                timestamp: new Date()
            });
            return;
        }

        const user = await client.user.create({
            data: {
                email,
                password: hashedPassword,
                name,
                role
            }
        });

        res.status(200).send("User created successfully");
    } catch (error) {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        });
        return;
    }
});


app.post("/auth/login", async (req, res) => {
    try {
        const parsedData = loginSchema.safeParse(req.body);

        if (!parsedData.success) {
            res.status(403).json({
                error: "Missing required field",
                statusCode: 403,
                timestamp: new Date()
            });
            return;
        }

        const email = parsedData.data.email;
        const password = parsedData.data.password;

        const user = await client.user.findFirst({
            where: {
                email
            }
        });

        if (!user) {
            res.status(404).json({
                error: "User not found",
                statusCode: 404,
                timestamp: new Date()
            });
            return;
        }
        const isCorrectPassowrd = await bcrypt.compare(password, user.password);
        if (!isCorrectPassowrd) {
            res.status(405).json({
                error: "Incorrect Password",
                statusCode: 405,
                timestamp: new Date()
            });
            return;
        }

        const secret = process.env.JWT_SECRET as string;
        const token = jwt.sign({
            userId: user.id,
            role: user.role
        }, secret);

        res.status(200).json({
            token: token
        });
    } catch (error) {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        });
    }
});


app.get("/me", authMiddleware, async (req, res) => {
    try {
        const id = req.userId;
        const user = await client.user.findFirst({
            where: {id}
        });

        if (!user) {
            res.status(404).json({
                error: "User not found",
                statusCode: 404,
                timestamp: new Date()
            });
            return;
        }
        res.status(200).send(user);
    } catch (error) {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        });
    }
});

app.post("/courses", authMiddleware, instructorMiddleware, async (req, res) => {
    try {

        const parsedData = createCourseSchema.safeParse(req.body);
        if (!parsedData.success){
            res.status(403).json({
                error: "Missing required fields",
                statusCode: 403,
                timestamp: new Date()
            });
            return;
        }

        const title = parsedData.data.title;
        const description = parsedData.data.description;
        const price = parsedData.data.price;
        const userId = req.userId;
        const course = await client.course.create({
            data: {
                title,
                description,
                price,
                instructorId: userId
            }
        });

        if(!course) {
            res.status(404).json({
                error: "Failed to create the course now, try again later",
                statusCode: 404,
                timestamp: new Date()
            });
            return;
        }

        res.status(200).send(course);
    } catch (error) {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        });
    }
});


app.get("/courses", async (req, res) => {
    try{
        if(! req.query.page || !req.query.limit) {
            const courses = await client.course.findMany();

            if (!courses) {
                res.status(406).json({
                    error: "Can;t find courses right now",
                    statusCode: 406,
                    timestamp: new Date()
                });
                return;
            }

            res.status(200).send(courses);
        }else {
            const page = parseInt(req.query.page as string) || 1;
            const limit = parseInt(req.query.limit as string) || 10;
            let skip = page > 1 ? page-1 * limit : 0;

            const total = await client.course.count();

            const courses = await client.course.findMany({
                skip,
                take: limit
            });

            if (!courses) {
                res.status(406).json({
                    error: "Can;t find courses right now",
                    statusCode: 406,
                    timestamp: new Date()
                });
                return;
            }

            res.status(200).json({
                data: courses,
                total,
                page,
                limit
            });
        }
    }catch {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        })
    }
});


app.get("/courses/:id", async (req, res) => {
    const id = req.params.id;

    try {
        const course = await client.course.findFirst({
            where: {
                id
            },
            include: {lessons: true}
        });

        if (!course) {
            res.status(404).json({
                error: "Course Not found",
                statusCode: 404,
                timestamp: new Date()
            });
            return;
        }

        res.status(200).send(course);
    } catch (error) {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        });
    }
});


app.patch("/courses/:id", authMiddleware, instructorMiddleware, async (req, res) => {
    try {
        const courseId = req.params.id as string;

        const title = req.body.title;
        if (!title){
            res.status(403).json({
                error: "Missing required field",
                statusCode: 403,
                timestamp: new Date()
            });
            return;
        }

        const course = await client.course.update({
            where: {
                id: courseId
            },
            data: {
                title
            }
        });

        if (!course){
            res.status(404).json({
                error: "Course not found",
                statusCode: 404,
                timestamp: new Date()
            });
            return;
        }

        res.status(200).send(course);
    } catch (error) {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        });
    }
})


app.delete("/courses/:id", authMiddleware, instructorMiddleware, async (req, res) => {
    const id = req.params.id as string;
    const role = req.role;
    const userId = req.userId;

    try {
        const course = await client.course.findFirst({
            where: { id }
        });

        if (!course) {
            res.status(404).json({
                error: "No such course exist",
                statusCode: 404,
                timestamp: new Date()
            });
            return;
        }

        const deletedCouse = await client.course.delete({
            where: {id}
        });

        if (!deletedCouse) {
            res.status(405).json({
                error: "Fail to delete the course, try again later",
                statusCode: 405,
                timestamp: new Date()
            });
            return;
        }

        res.status(200).send({message: "Course deleted"});
    } catch (error) {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        })
    }
});


app.post("/lessons", authMiddleware, instructorMiddleware, async (req, res) => {
    try {
        const userId = req.userId;
        const role = req.role;

        const parsedData = createLessonSchema.safeParse(req.body);

        if (!parsedData.success){
            res.status(403).json({
                error: "Missing required fields",
                statusCode: 403,
                timestamp: new Date()
            });
            return;
        }

        const title = parsedData.data.title;
        const content = parsedData.data.content;
        const courseId = parsedData.data.courseId;

        const course = await client.course.findFirst({
            where: {
                id: courseId
            }
        });

        if (!course) {
            res.status(404).json({
                error: "Course not found",
                statusCode: 404,
                timestamp: new Date()
            });
            return;
        }

        if (course.instructorId !== userId) {
            res.status(403).json({
                error: "You can't create lessons as you are not the owner",
                statusCode: 403,
                timestamp: new Date()
            });
            return;
        }

        const lesson = await client.lesson.create({
            data: {
                title,
                content,
                courseId
            }
        });

        if (!lesson) {
            res.status(405).json({
                error: "Can't create new lesson now, try again later",
                statusCode: 405,
                timestamp: new Date()
            });
            return;
        }

        res.status(200).send(lesson);
    } catch (error) {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        })
    }
});


app.get("/courses/:courseId/lessons", async (req, res) => {
    const courseId = req.params.courseId;
    try {
        const course = await client.course.findFirst({
            where: {id: courseId},
            include: {lessons: true}
        });

        if (!course) {
            res.status(404).json({
                error: "No such course exist",
                statusCode: 404,
                timestamp: new Date()
            });
            return;
        }

        res.status(200).send(course.lessons);
    } catch (error) {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        });
    }
});


app.post("/purchases", authMiddleware, async (req, res) => {
    try {
        const parsedData = purchaseCourseSchema.safeParse(req.body);
        const userId = req.userId;
        const role = req.role;
        if (role !== "STUDENT") {
            res.status(403).json({
                error: "Only students can purchase courses",
                statusCode: 403,
                timestamp: new Date()
            });
            return;
        }

        if (!parsedData.success) {
            res.status(403).json({
                error: "Missing required field",
                statusCode: 403,
                timestamp: new Date()
            });
            return;
        }

        const courseId = parsedData.data.courseId;

        const courseExist = await client.course.findFirst({
            where: {id: courseId}
        });

        if (!courseExist) {
            res.status(404).json({
                error: "Course not found",
                statusCode: 404,
                timestamp: new Date()
            });
            return;
        }

        const ifAlreadyPurchased = await client.purchase.findFirst({
            where: {
                userId,
                courseId
            }
        });

        if (ifAlreadyPurchased) {
            res.status(405).json({
                error: "Course already purchased",
                statusCode: 405,
                timestamp: new Date()
            });
            return;
        }

        const purchases = await client.purchase.create({
            data: {
                courseId: courseId,
                userId: userId
            }
        });

        if (!purchases) {
            res.status(500).json({
                error: "Something went wrong while purchasing the course",
                statusCode: 500,
                timestamp: new Date()
            });
            return;
        }

        res.status(200).send(purchases);
    } catch (error) {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        });
    }
});


app.get("/users/:id/purchases", authMiddleware, async (req, res) => {
    const userId = req.userId;
    if (userId !== req.params.id) {
        res.status(403).json({
            error: "You are not authorized to access this resource",
            statusCode: 403,
            timestamp: new Date()
        });
        return;
    }
    try {
        if(!req.query.page || !req.query.limit) {
            const userId = req.params.id;
            const purchases = await client.purchase.findMany({
                where: {userId},
                include: {course: true}
            });

            if (!purchases) {
                res.status(404).json({
                    error: "No purchases found for this user",
                    statusCode: 404,
                    timestamp: new Date()
                });
                return;
            }

            res.status(200).send(purchases);
        }else {
            const userId = req.params.id;
            const page = parseInt(req.query.page as string) || 1;
            const limit = parseInt(req.query.limit as string) || 10;
            let skip = page > 1 ? page-1 * limit : 0;

            const total = await client.purchase.count({
                where: {userId}
            });

            const purchasedCourses = await client.purchase.findMany({
                where: {userId},
                skip,
                take: limit
            });

            res.status(200).json({
                data: purchasedCourses,
                total,
                page,
                limit
            });
        }
    } catch (error) {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        });
    }
});


app.get("/courses/:id/stats", async (req, res) => {
    try {
        const id = req.params.id;
        const totalPurchases = await client.purchase.findMany({
            where: {courseId: id}
        });

        const courseDetails = await client.course.findFirst({
            where: {id}
        });

        const totalRevenue = totalPurchases.length * courseDetails?.price!;

        res.status(200).json({
            totalPurchases,
            totalRevenue,
            coursePrice: courseDetails?.price
        });
    } catch (error) {
        res.status(500).json({
            error: "Internal error",
            statusCode: 500,
            timestamp: new Date()
        });
    }
});


const port = process.env.PORT || 3000;
app.listen(port, async () => {
    console.log(`app is running on port : ${port}`);
});