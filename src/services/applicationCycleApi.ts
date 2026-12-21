import { api } from "@/lib/api";
import type { TestApplicationsResponse } from "@/lib/applicationCycle";

export class ApplicationCycleApiService {
  static async listTestApplications(testId: string): Promise<TestApplicationsResponse> {
    const response = await api.get<TestApplicationsResponse>(`/test/${testId}/applications`);
    return response.data;
  }

  static async deleteTestApplication(testId: string, applicationId: string): Promise<void> {
    await api.delete(`/test/${testId}/applications/${applicationId}`);
  }

  static async deleteAnswerSheetApplication(
    gabaritoId: string,
    applicationId: string
  ): Promise<void> {
    await api.delete(`/answer-sheets/gabaritos/${gabaritoId}/applications/${applicationId}`);
  }
}
