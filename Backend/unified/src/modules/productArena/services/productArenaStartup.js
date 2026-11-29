export async function startAfterProductArenaIndexes({
	ProductChallengeModel,
	ProductEnrollmentModel,
	ProductEvaluationModel,
	EvaluationJobModel,
	RepositoryInspectionEvidenceModel,
	EvaluationQuotaModel,
	ChallengeAiQuotaModel,
	startServer,
}) {
	await Promise.all([
		ProductChallengeModel.createIndexes(),
		ProductEnrollmentModel.createIndexes(),
		ProductEvaluationModel?.createIndexes(),
		EvaluationJobModel?.createIndexes(),
		RepositoryInspectionEvidenceModel?.createIndexes(),
		EvaluationQuotaModel?.createIndexes(),
		ChallengeAiQuotaModel?.createIndexes(),
	]);
	return startServer();
}
