package com.bankcore360.dto;

import java.util.List;
import java.util.Map;

public class AiChatResponse {

    private String response;
    private String answer;
    private String intent;
    private String selectedAgent;
    private List<String> relevantPolicies;
    private List<Map<String, Object>> sources;
    private List<Integer> matchedChunkIds;
    private Map<String, Double> queryPoint;
    private Map<String, Object> data;
    private List<String> suggestedNextSteps;
    private String disclaimer = "Educational AI Banking Assistant guidance. Final credit evaluation rests solely with bank Maker and Manager officials.";

    public AiChatResponse() {
    }

    public AiChatResponse(String response, String intent, List<String> relevantPolicies, List<String> suggestedNextSteps) {
        this.response = response;
        this.intent = intent;
        this.relevantPolicies = relevantPolicies;
        this.suggestedNextSteps = suggestedNextSteps;
    }

    public String getResponse() {
        return response;
    }

    public void setResponse(String response) {
        this.response = response;
    }

    public String getIntent() {
        return intent;
    }

    public void setIntent(String intent) {
        this.intent = intent;
    }

    public List<String> getRelevantPolicies() {
        return relevantPolicies;
    }

    public void setRelevantPolicies(List<String> relevantPolicies) {
        this.relevantPolicies = relevantPolicies;
    }

    public List<String> getSuggestedNextSteps() {
        return suggestedNextSteps;
    }

    public void setSuggestedNextSteps(List<String> suggestedNextSteps) {
        this.suggestedNextSteps = suggestedNextSteps;
    }

    public String getDisclaimer() {
        return disclaimer;
    }

    public void setDisclaimer(String disclaimer) {
        this.disclaimer = disclaimer;
    }

    public String getAnswer() {
        return answer != null ? answer : response;
    }

    public void setAnswer(String answer) {
        this.answer = answer;
    }

    public String getSelectedAgent() {
        return selectedAgent;
    }

    public void setSelectedAgent(String selectedAgent) {
        this.selectedAgent = selectedAgent;
    }

    public List<Map<String, Object>> getSources() {
        return sources;
    }

    public void setSources(List<Map<String, Object>> sources) {
        this.sources = sources;
    }

    public Map<String, Object> getData() {
        return data;
    }

    public void setData(Map<String, Object> data) {
        this.data = data;
    }

    public List<Integer> getMatchedChunkIds() {
        return matchedChunkIds;
    }

    public void setMatchedChunkIds(List<Integer> matchedChunkIds) {
        this.matchedChunkIds = matchedChunkIds;
    }

    public Map<String, Double> getQueryPoint() {
        return queryPoint;
    }

    public void setQueryPoint(Map<String, Double> queryPoint) {
        this.queryPoint = queryPoint;
    }
}

